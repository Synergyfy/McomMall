# Access Passes on MCOM Mall — Implementation Plan

Status: **Backend implemented; UI and upstream sync pending**
Source concept: MCOM Rewards `apps/api/src/resources/access-passes/`
Target: MCOM Mall (`apps/mcom_mallAPI`, `apps/McomMall`, `apps/McomMallAdmin`)

## Implementation status (current)

| Area | Status |
| --- | --- |
| Database schema (`1800000000070-AddAccessPasses`, 7 tables) | Done, applied locally |
| Catalogue CRUD + schema endpoint | Done |
| Grant ledger, same-plan stacking, snapshot, revoke + audit events | Done |
| Effective entitlement resolver + capability fallback | Done |
| Subscription guard pass fallback with expiry-aware cache | Done |
| Code generation, binding, list/update/revoke/resend | Done |
| Row-locked code redemption | Done |
| Free-pass purchase (no provider call) | Done |
| Paid checkout via MCOM Pay (Stripe/PayPal/wallet) + webhook backstop | Done |
| Plan-aware purchase modes: immediate / after-plan / redeemable code | Done |
| Self-service "Your codes" list (`GET /access-passes/codes/mine`) | Done |
| Durable email outbox + code/revocation templates | Done |
| Hourly expiry sweep for grants, codes and stale checkouts | Done |
| Unit tests (dates, plans, codes, entitlement) + real-DB smoke test | Done |
| Mall user UI (store, checkout, My Pass, redeem) | Done, tested desktop + 390px mobile |
| Admin plan builder + list/deactivate UI | Done (`/admin/access-passes`, `/admin/access-passes/new`) |
| Admin codes/subscribers UI | Pending |
| Local seed for sample pass plans | Done (`pnpm seed:access-passes`) |
| Mall nav `disabledNavIds` enforcement | Pending |
| Central/Rewards inbound sync | Pending contract confirmation |
| Concurrency/time-boundary e2e tests | Pending |

---

## 1. Purpose

Bring the **access pass** product to MCOM Mall: a prepaid, fixed-duration, single-product entitlement that grants a snapshotted bundle of quotas, feature flags, and disabled navigation until an expiry date.

The plan below:

1. Checks the source document against how Mall actually works.
2. Records the design decisions that must change for Mall.
3. Defines the data model, lifecycle, purchase/redeem/grant flows, enforcement, API, UI, jobs, and integrations.
4. Gives a phased delivery sequence with acceptance criteria.

No code is changed by this document.

---

## 2. Review of the source document against MCOM Mall

### 2.1 What transfers directly

- The three-entity shape: **catalogue (plans)**, **inventory (codes)**, **ledger (grants)**.
- Snapshotting plan values onto the grant.
- One-off purchase, code redemption, admin grant, upstream grant.
- Stacking the same plan by extending expiry from `max(now, current expiry)`.
- Different plans coexisting, latest expiry wins.
- Read-time expiry checks plus an hourly sweep.
- Explicit revocation with reason and email.
- Idempotent fulfilment and row-locked code redemption.
- Durable email outbox for code delivery and revocation.
- Plan deactivation only blocks new purchases/redemptions.

### 2.2 Where the source document does **not** map 1:1 to Mall

| Source document | MCOM Mall reality | Decision |
| --- | --- | --- |
| Account scope is a **business** | Mall entitlements are checked per **user** (`MembershipService`, `CapabilityService`, `SubscriptionGuard` all take `userId`). A business belongs to a user. | Scope grants to `user_id`. Add optional `business_id` only if a future per-location pass is required. |
| Access pass is the fallback after a plan | Mall already has three sources: local plan → Central bundled grant → trial | Access pass becomes the **fourth, lowest-precedence** source. |
| Plan detail is flat | Mall `plans` → `plan_variants` → prices, always exactly 3 tiers | Do **not** reuse `plans`/`plan_variants`. Create separate `access_pass_plans` with one price, one duration, one configuration. |
| Configuration shape is generic | Mall already defines `CapabilityConfig` (`quotas`, `featureFlags`) and `PlanVariantConfiguration` adds `disabledNavIds` | Reuse Mall's quota/flag keys exactly so existing enforcement code works unchanged. Promote `disabledNavIds` into the shared capability type. |
| Payment providers: Stripe, PayPal, wallet | Mall routes all customer payments through **MCOM Pay** via `PaymentOrchestratorService`; direct provider fallback is intentionally disabled | Use `PaymentOrchestratorService` with rails `stripe`, `paypal`, `mcom_wallet`. Reject zero-value charges for free passes. |
| Email is a durable outbox | Mall `EmailService` is best-effort and inline; no queue | Build a dedicated `access_pass_email_outbox` + retrying processor. |
| `disabledNavIds` hides navigation | Mall stores `disabledNavIds` on plan variants and has an admin editor, but the dashboard menu does not enforce it | Add stable nav ids and enforce them in the Mall dashboard for both plans and passes. |
| Grants are one row per acquisition | Mall `memberships` is one row per user | Use one active grant per `(user, plan)` extended on renewal, plus an immutable grant-event ledger for audit. Different plans are separate rows. |
| Upstream is "Central" | Mall already has HMAC-verified `membership.updated` sync and MCOM Rewards partner events over the service mesh | Reuse the same security patterns; add a namespaced access-pass sync surface. |

### 2.3 Key architectural conclusion

Keep access passes **orthogonal** to `plans` and `memberships`:

```
Capability resolution order (highest → lowest)
1. Local Mall plan purchase / admin / trial      memberships
2. Central bundled membership grant              mcom_central_membership_grants
3. Active trial                                  memberships (isTrial)
4. Active access pass                            access_pass_grants
5. None
```

A pass never modifies a membership and a membership never modifies a pass. They only compete in the resolver. When a plan is active, its configuration wins; when no plan is active, the newest-expiring active pass supplies configuration.

---

## 3. Current Mall touchpoints (verified)

| Concern | Existing file(s) | Relevance |
| --- | --- | --- |
| Capability config | `apps/mcom_mallAPI/src/resources/capability/interfaces/capability-config.interface.ts` | Quota/flag shape the pass must reuse |
| Capability enforcement | `capability.service.ts` and guards | All write-path checks funnel through `getEffectiveConfig` |
| Quota usage | `capability.controller.ts` (`/capability/usage`, `/capability/effective-config`) | Add `source` + pass info |
| Subscription gate | `common/guards/subscription.guard.ts`, `common/decorators/require-subscription.decorator.ts` | A pass must satisfy "subscription required" |
| Plan catalogue | `resources/plans/*` | Do not reuse; use as an implementation pattern |
| Membership precedence | `resources/membership/membership.service.ts` (`resolveEffectiveMembership`) | Pass sits after this |
| Central sync | `resources/membership-sync/*` | HMAC, dedupe, event claim, namespaced grants pattern |
| Payments | `resources/payments/services/payment-orchestrator.service.ts`, `payments.events.ts` | Rail abstraction and `MCOM_PAY_PURCHASE_PAID` webhook completion |
| Purchase listener pattern | `membership/membership-payment.listener.ts` | Copy for `ACCESS_PASS` purpose |
| Email | `resources/email/*` | Add templates and outbox sender |
| Frontend menu | `apps/McomMall/lib/menu-items.ts`, `dashboard/component/MenuContent.tsx` | Add ids and filtering |
| Admin plan editor | `apps/McomMallAdmin/app/admin/plans/*`, `settings/business-sidebar/page.tsx` | Reuse configuration editor patterns |
| Migrations | `apps/mcom_mallAPI/src/database/migrations/*` | Add a single new migration |

---

## 4. Target data model

All new tables use `AbstractBaseEntity` conventions (`uuid`, `created_at`, `updated_at`, `deleted_at`), snake_case DB names, and the existing `moneyTransformer` for money columns.

### 4.1 `access_pass_plans` — catalogue

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `name` | varchar | Display name |
| `slug` | varchar unique | URL-safe |
| `description` | text nullable | Marketing copy |
| `price` | bigint (money transformer) | 0 = free |
| `currency` | char(3) default `GBP` | |
| `duration_days` | int | `> 0` check |
| `features` | text[] / simple-array | Marketing bullets |
| `configuration` | jsonb | `{ quotas, featureFlags, disabledNavIds }` |
| `is_active` | boolean default true | Existence / redeemability |
| `purchase_enabled` | boolean default true | Can be bought |
| `code_redemption_enabled` | boolean default true | Codes can unlock it |
| `visibility` | varchar default `public` | `public` / `hidden` |
| `is_snapshot` | boolean default false | True for Central-created unknown plans |
| `external_plan_id` | varchar nullable, indexed | Central/Rewards mapping key |
| `metadata` | jsonb nullable | Audit / upstream payload |
| timestamps + `deleted_at` | | |

Indexes: unique `slug`; `(is_active, purchase_enabled)`; `external_plan_id`.

Validation: slug regex, non-negative price, `duration_days` between 1 and 3650, configuration validated against the shared Mall quota/flag schema.

### 4.2 `access_pass_codes` — inventory

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `code` | varchar unique | Canonical uppercase `MCOM-XXXX-XXXX` |
| `plan_id` | uuid FK → `access_pass_plans` (restrict) | |
| `assigned_email` | varchar nullable, indexed lower(email) | Optional recipient |
| `assigned_user_id` | uuid nullable FK → users (set null) | Optional binding |
| `restrict_to_assigned_user` | boolean default false | |
| `status` | enum `active/exhausted/revoked/expired` | |
| `max_uses` | int default 1 | `> 0` |
| `times_used` | int default 0 | `0 <= times_used <= max_uses` |
| `expires_at` | timestamptz nullable | Code expiry, not pass expiry |
| `note` | text nullable | Internal |
| `created_by_admin_id` | uuid nullable | Audit |
| `last_used_at` | timestamptz nullable | |
| `email_sent_at` | timestamptz nullable | |
| `revoked_at`, `revoked_reason`, `revoked_by_admin_id` | | |
| timestamps + `deleted_at` | | |

Indexes: unique `code`; `(status, expires_at)`; `(plan_id, status)`; `lower(assigned_email)`.

### 4.3 `access_pass_grants` — entitlement ledger

One **active** grant per `(user_id, plan_id)`; renewals extend it. Different plans produce separate rows. Expired/revoked rows remain for history.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `user_id` | uuid FK → users (cascade) | Owner |
| `plan_id` | uuid FK → `access_pass_plans` (set null) | Origin |
| `code_id` | uuid FK → codes (set null) | If redeemed |
| `source` | enum `purchase/code/admin/central` | |
| `status` | enum `active/expired/revoked` | |
| `starts_at` | timestamptz | Grant start |
| `expires_at` | timestamptz, indexed | Access end |
| `plan_name` | varchar | Snapshot |
| `duration_days` | int | Snapshot |
| `features` | text[] | Snapshot |
| `configuration` | jsonb | Snapshot |
| `price` | bigint (money transformer) | Snapshot |
| `currency` | char(3) | Snapshot |
| `transaction_id` | varchar nullable, indexed | Local payment ref or `CENTRAL-...` |
| `payment_provider` | varchar nullable | `stripe` / `paypal` / `mcom_wallet` / null |
| `granted_by_admin_id` | uuid nullable | |
| `revoked_at`, `revoked_reason`, `revoked_by_admin_id` | | |
| `external_plan_id` | varchar nullable | Central mapping |
| `metadata` | jsonb nullable | Raw upstream payload |
| timestamps + `deleted_at` | | |

Indexes:
- `(user_id, status, expires_at DESC)` for effective resolution.
- **Partial unique** `(user_id, plan_id) WHERE status = 'active'` to guarantee one active grant per plan.
- `transaction_id`, `source`, `plan_id`.

### 4.4 `access_pass_grant_events` — immutable audit

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `grant_id` | uuid FK → grants | |
| `event_type` | enum `granted/extended/revoked/expired` | |
| `source` | enum | |
| `code_id`, `checkout_id` | uuid nullable | |
| `transaction_id` | varchar nullable | |
| `delta_days` | int nullable | For extensions |
| `expires_at_before`, `expires_at_after` | timestamptz nullable | |
| `actor_admin_id` | uuid nullable | |
| `metadata` | jsonb nullable | |
| `created_at` | timestamptz | |

This preserves per-acquisition audit even though the active grant row is extended.

### 4.5 `access_pass_checkouts` — idempotent purchase

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `user_id` | uuid FK | |
| `plan_id` | uuid FK | |
| `provider` | enum `stripe/paypal/mcom_wallet/free` | |
| `status` | enum `pending/paid/failed/expired` | |
| `amount` | bigint (money transformer) | Server-resolved |
| `currency` | char(3) | |
| `idempotency_key` | varchar unique | Client or deterministic server key |
| `charge_id` | varchar nullable | MCOM Pay charge |
| `provider_ref` | varchar nullable | Intent/order/hold |
| `grant_id` | uuid nullable FK → grants | Fulfilment result |
| `failure_reason` | text nullable | |
| `metadata` | jsonb nullable | |
| timestamps | | |

### 4.6 `access_pass_email_outbox` — durable delivery

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `type` | enum `code_delivery/revocation_notice` | |
| `recipient_email` | varchar | |
| `dedupe_key` | varchar unique | Prevention of duplicate sends |
| `payload` | jsonb | Template context |
| `status` | enum `pending/processing/sent/failed` | |
| `attempts` | int default 0 | |
| `max_attempts` | int default 5 | |
| `next_attempt_at` | timestamptz | Exponential backoff |
| `last_error` | text nullable | |
| `sent_at` | timestamptz nullable | |
| timestamps | | |

Index: `(status, next_attempt_at)`.

### 4.7 `access_pass_sync_events` — upstream dedupe

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `event_id` | varchar unique | Upstream idempotency key |
| `event_type` | varchar | e.g. `access_pass.granted`, `access_pass.revoked` |
| `status` | enum `received/processing/applied/ignored/failed` | |
| `payload` | jsonb | Raw |
| `error` | text nullable | |
| `processed_at` | timestamptz nullable | |
| timestamps | | |

---

## 5. Configuration contract

The pass configuration must be **byte-compatible** with Mall's capability resolver:

```jsonc
{
  "quotas": {
    "allowProductListing": true,
    "allowServiceListing": true,
    "maxProducts": 5,
    "maxServices": 5,
    "maxGiftCardTemplates": 1,
    "maxCouponTemplates": 1,
    "maxLoyaltyPrograms": 0,
    "maxImagesPerListing": 3,
    "featuredListingAllowance": 0
  },
  "featureFlags": {
    "priorityInSearch": false,
    "advancedAnalytics": true,
    "dedicatedSupport": false,
    "allowCustomBranding": false,
    "allowGroupCreation": false
  },
  "disabledNavIds": ["nav.marketplace"]
}
```

Rules:
- `-1` = unlimited for numeric quotas.
- Numeric = quota; boolean = feature flag.
- Unknown keys are rejected at the API boundary, not silently stored.
- `disabledNavIds` is promoted into `CapabilityConfig` as an optional array so plan and pass resolution return the same shape.
- Extract the schema definition used by `SystemPlanController.getSchema()` into a shared constant/service (`capability-schema.ts`) and reuse it for `/access-passes/schema` so the two cannot drift.

---

## 6. Lifecycle and time rules

```
purchase / code / admin / central
              │
              ▼
           ACTIVE ──────────────► EXPIRED  (expires_at <= now; hourly sweep)
              │
              └──────────────────► REVOKED  (admin/upstream; immediate; reason emailed)
```

- **Stacking (same plan):** find the active grant for `(user, plan)`. New expiry = `max(now, existing.expires_at) + duration_days`. Update the row, append a `grant_events` row with `event_type='extended'`.
- **New plan:** create a new active grant starting now, expiring `now + duration_days`. Both plans can be active; the one with the latest `expires_at` is effective.
- **Expired grant renewal:** if no active grant exists, create a new row. The partial unique index allows this because the old row is `expired`.
- **Expiry sweep:** hourly, `active → expired` where `expires_at <= now()`; `codes.active → expired` where `expires_at <= now()`; stale `pending` checkouts older than 24h → `expired`.
- **Read-time truth:** every access check requires `status='active' AND expires_at > now()`. The sweep is cleanup only.
- **Revocation:** admin sets `status='revoked'`, `revoked_at`, `revoked_reason`, `revoked_by_admin_id`; appends event; enqueues email. Immediate.
- **Plan deactivation:** does not touch grants. Only blocks new purchase/redeem.
- **Plan edit:** does not touch existing grants (snapshot). An explicit admin flag can later propagate configuration to active grants, but this is **out of MVP scope**.

All date arithmetic is UTC, reusing `PlanExpiryService`-style `addDays` semantics.

---

## 7. Acquisition flows

### 7.1 Direct purchase

Endpoints:
- `POST /api/v1/access-passes/purchase/initiate`
- `POST /api/v1/access-passes/purchase/confirm`

Initiate:
1. Load plan by id; require `is_active && purchase_enabled`.
2. Resolve amount from the DB only. Never trust client price.
3. If `price === 0`:
   - In one transaction, create a `paid` checkout with provider `free`, create/extend the grant, link `grant_id`, enqueue email if needed, clear caches.
   - Return `{ status: 'granted', checkout, grant }`. **Never call MCOM Pay for a zero-value charge.**
4. If `price > 0`:
   - Create a `pending` checkout keyed by `idempotency_key` (unique). Repeating the same key returns the same checkout and provider intent.
   - Call `PaymentOrchestratorService.initiate` with:
     - `rail` from provider,
     - `amount`, `currency`,
     - `payer: { mallUserId, centralUserId }`,
     - `reference: access-pass-<checkoutId>`,
     - `idempotencyKey`,
     - `metadata: { localContext: { purpose: 'ACCESS_PASS', checkoutId, userId, planId } }`,
     - `intent: 'PURCHASE'`.
   - Wallet requires a linked `centralUserId`; otherwise return the existing "wallet not linked" error.
   - Persist `charge_id` / `provider_ref` / `holdId` on the checkout.
   - Return the provider-specific payload (`clientSecret`, `orderId`/`approvalUrl`, or `holdId`).

Confirm:
1. Load checkout by `checkoutId` (or idempotency key) with `pessimistic_write`.
2. If `status === 'paid'` and `grant_id` exists, return the existing grant — idempotent.
3. For `free`, grant is already done.
4. For paid, call `PaymentOrchestratorService.confirm` with the stored amount and context.
5. On success, mark checkout `paid`, fulfil the grant in the same transaction if possible, link `grant_id`, append event, enqueue email, clear caches.
6. On provider failure, mark `failed` with reason and return a 402/400.

Webhook backstop:
- Add `AccessPassPaymentListener` subscribed to `MCOM_PAY_PURCHASE_PAID`.
- Ignore payloads whose `purpose !== 'ACCESS_PASS'`.
- The frozen context carries `checkoutId` and `planId`; call the same idempotent `fulfilCheckout(checkoutId, chargeId)` used by confirm.
- This guarantees a paid pass is granted even if the browser closes.
- `payment.succeeded` dedupe already exists in `McomPayService`; the checkout row is the second idempotency guard.

Idempotency rules:
- Unique `access_pass_checkouts.idempotency_key`.
- Unique `(user, plan)` partial active grant.
- `fulfilCheckout` must be safe to call twice: check `status`/`grant_id` under a row lock.
- Provider idempotency key format: `access-pass-<userId>-<planId>-<clientKey>` (bounded to 255 chars).

### 7.1a Plan-aware purchase modes (implemented)

When the buyer already has an active plan (local or Central), the dashboard
shows a choice before checkout. The backend stores the selected
`fulfilmentMode` on `access_pass_checkouts`.

| Mode | Behaviour |
| --- | --- |
| `immediate` | Grant now. While the plan is active the pass is on standby; its expiry is `max(now, existing pass expiry) + duration`. If that expiry lands before the plan ends, the UI warns that the pass may never be used. |
| `after_plan` | Grant now with expiry `max(plan end, existing pass expiry) + duration`. The full duration is preserved after the plan ends. `activationAfter` is stored in grant metadata for display. |
| `code` | Do not grant. After payment (or immediately for a free pass), issue a single-use code bound to the buyer, email it through the outbox, and expose it in “Your codes” (`GET /access-passes/codes/mine`). |

The choice sheet compares the plan expiry with the pass expiry and recommends
`after_plan` when immediate would expire first. `after_plan` is hidden when an
existing pass already extends beyond the plan end, because extension and
after-plan would be identical.

### 7.2 Code redemption

Endpoint: `POST /api/v1/access-passes/redeem` `{ code }`.

Single transaction with `pessimistic_write` on the code row:

1. Normalize `code` (trim, uppercase).
2. `SELECT ... FOR UPDATE` the code by canonical value.
3. Validate:
   - exists → 404 `CODE_NOT_FOUND`
   - `status='active'` → 409 `CODE_NOT_ACTIVE` (with specific reason for exhausted/revoked/expired)
   - `expires_at` null or `> now()` → 410 `CODE_EXPIRED`
   - `times_used < max_uses` → 409 `CODE_EXHAUSTED`
   - plan exists, `is_active`, `code_redemption_enabled` → 409 `PLAN_NOT_REDEEMABLE`
   - binding:
     - if `restrict_to_assigned_user` and `assigned_user_id` is set → must equal current user
     - else if `restrict_to_assigned_user` and `assigned_email` is set → must match current user email case-insensitively
     - unrestricted codes can be redeemed by anyone
4. Grant/extend via the shared grant service using the **plan snapshot**.
5. Increment `times_used`, set `last_used_at`; set `status='exhausted'` when `times_used >= max_uses`.
6. Append `grant_events`; clear caches; commit.
7. Return `{ grant, plan, expiresAt, daysRemaining }`.

Concurrency: the row lock serializes two simultaneous redemptions of the same single-use code; exactly one succeeds. If a lock timeout occurs, return 409 `REDEMPTION_IN_PROGRESS` and let the client retry.

### 7.3 Admin / Central grant

- Admin: `POST /api/v1/access-passes/admin/grants` with `{ userId | email, planId, durationDays?, expiresAt?, source:'admin', note? }`.
  - `durationDays` defaults to plan duration; explicit `expiresAt` is allowed for upstream parity.
  - Snapshot the plan at grant time.
  - Audit: `granted_by_admin_id`, `grant_events`.
- Central: `POST /api/v1/system/access-passes/grants` guarded by `McomSolutionAuthGuard`, or `POST /api/v1/webhooks/access-pass` with HMAC.
  - Payload includes `transactionId` (e.g. `CENTRAL-<membershipId>`), `externalPlanId`, user identity, plan detail, expiry, status.
  - Resolve local user by `centralUserId`, then email.
  - Map plan by `external_plan_id` → local plan id → slug → name.
  - If no local plan: create a hidden snapshot plan (`is_active=false`, `purchase_enabled=false`, `code_redemption_enabled=false`, `visibility='hidden'`, `is_snapshot=true`) from the payload and grant against it. This honours paid access rather than denying it.
  - Namespace the grant by `transactionId` so cancellation can revoke only upstream-created records.
  - Deduplicate on `eventId` in `access_pass_sync_events`.

### 7.4 Bundled with a Central membership

Two options, in order of preference:

1. **Extend the existing `membership.updated` webhook** to carry an optional `accessPass` bundle. Map by `externalPlanId`/slug/name and grant until membership expiry. On `expired`/`cancelled`/`inactive`, revoke only grants where `source='central' AND transaction_id LIKE 'CENTRAL-%'` (or the specific namespace).
2. If Central cannot change that payload, add a dedicated `access_pass.*` webhook as in 7.3 and let Central send both.

Either way:
- Never revoke local purchase/code/admin grants.
- Never let a Central pass overwrite a local plan; it is only a fallback in the resolver.

### 7.5 Rewards-originated grant (optional, later)

If MCOM Rewards should be able to issue a Mall access pass as a reward:
- `POST /api/v1/partner/access-passes/grants` guarded by `ServiceAuthGuard` + `RequireServiceScopes(SERVICE_SCOPE_MALL_WRITE)`.
- Body mirrors the Central grant with an `externalRef` for idempotency.
- Revoke by `externalRef`.
- Emit `access_pass.granted` / `access_pass.revoked` events for reconciliation.

This is not required for MVP if Central is the only upstream.

---

## 8. Enforcement and entitlement resolution

### 8.1 New resolver

`AccessPassEntitlementService` (exported from `AccessPassModule`):

```ts
getEffectivePass(userId: string, now = new Date()): Promise<AccessPassGrant | null>
```

Query: `status='active' AND starts_at <= now AND expires_at > now`, order by `expires_at DESC`, one row. Because renewals extend the same plan row, this is the effective pass.

`getEffectiveConfig(userId)`:
1. Call `MembershipService.findActiveWithTier(userId)` and resolve the variant configuration exactly as today.
2. If no membership config, call `getEffectivePass` and return its snapshotted `configuration`.
3. Return `null` if neither.

Add optional `disabledNavIds` to `CapabilityConfig` so both paths return it.

### 8.2 Capability service

Modify `CapabilityService.getEffectiveConfig` to use the resolver above (or inject `AccessPassEntitlementService` and add the fallback). This automatically covers every existing write-path check:
- `product.service.ts` → `CREATE_PRODUCT`
- `services.service.ts` → `CREATE_SERVICE`
- `coupon.service.ts` / `coupon-product.service.ts`
- `gift-card.service.ts`
- `offer.service.ts`
- `stats.service.ts` → advanced analytics

Update `getUsageSummary` to include:
```jsonc
{
  "hasAccess": true,
  "source": "access_pass",       // or "membership" | "none"
  "planName": "Summer Boost",
  "expiresAt": "...",
  "daysRemaining": 12,
  "quotas": { ... },
  "features": { ... },
  "disabledNavIds": []
}
```

### 8.3 Subscription guard

Modify `SubscriptionGuard.canActivate`:
1. Keep customer bypass.
2. Resolve local membership as today (plan wins).
3. If none, check `AccessPassEntitlementService.getEffectivePass(user.id)`.
4. Only then require `centralUserId` / query Central.
5. Set `request.membershipSource = 'access_pass'` when a pass grants access.
6. Do not fail open for a *local* pass check error; log and continue to Central as today.

Caching:
- Existing `SubscriptionAccessCache` is keyed by `centralUserId` with a 5-minute TTL.
- Add pass decisions under a prefixed key (e.g. `pass:<userId>`) or a separate `AccessPassAccessCache`.
- Clear the cache on grant, extend, revoke, expiry, and Central sync.
- Do not cache a `true` decision beyond the grant's `expires_at` (cap TTL by remaining lifetime).

### 8.4 UI navigation

- Add stable ids to `apps/McomMall/lib/menu-items.ts` (`id: 'nav.marketplace'`, etc.).
- Expose `disabledNavIds` in `/capability/effective-config` and `/access-passes/me`.
- Filter `mainMenuItems`, `listingMenuItems`, `productMenuItems`, `serviceMenuItems`, `accountMenuItems`, `pluginMenuItems`, `historyMenuItems` in `MenuContent`, `BottomNav`, and `MobileDashboardHub`.
- Admin already has an id catalogue in `settings/business-sidebar/page.tsx`; reuse the same ids so plan and pass configs match.

---

## 9. API surface

### User-facing (JWT)

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/access-passes/plans` | Active, sellable plans (`purchase_enabled` by default; `?mode=code` includes code-redeemable) |
| `GET` | `/api/v1/access-passes/schema` | Quota/flag schema for editors (shared with `/system/plans/schema`) |
| `GET` | `/api/v1/access-passes/me` | Effective access source, current pass, days remaining, config, `disabledNavIds` |
| `POST` | `/api/v1/access-passes/purchase/initiate` | Start checkout or free grant (`fulfilmentMode`: `immediate`, `after_plan`, `code`) |
| `POST` | `/api/v1/access-passes/purchase/confirm` | Confirm payment and grant/code (idempotent) |
| `POST` | `/api/v1/access-passes/redeem` | Redeem a code |
| `GET` | `/api/v1/access-passes/codes/mine` | Active, unused codes assigned to the account |

### Admin (JWT + `RolesGuard` + `UserRole.ADMIN`)

| Method | Path | Purpose |
| --- | --- | --- |
| `GET/POST` | `/api/v1/access-passes/admin/plans` | List / create |
| `GET/PATCH/DELETE` | `/api/v1/access-passes/admin/plans/:id` | Read / update / deactivate (soft delete) |
| `GET/POST` | `/api/v1/access-passes/admin/codes` | List-with-filters / generate batch |
| `GET/PATCH/DELETE` | `/api/v1/access-passes/admin/codes/:id` | Read / update note/revoke / delete |
| `POST` | `/api/v1/access-passes/admin/codes/:id/resend` | Re-email a code |
| `GET` | `/api/v1/access-passes/admin/grants` | List grants with filters (status, plan, source, expiry, search) |
| `POST` | `/api/v1/access-passes/admin/grants` | Manual admin grant |
| `POST` | `/api/v1/access-passes/admin/grants/:id/revoke` | Revoke with reason |
| `GET` | `/api/v1/access-passes/admin/stats` | Codes issued/used, active grants, expiring soon |

### Upstream

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/v1/webhooks/access-pass` | HMAC (`X-Mcom-Webhook-Signature`) | Central grant/revoke |
| `POST` | `/api/v1/system/access-passes/grants` | `McomSolutionAuthGuard` | Central RPC grant |
| `POST` | `/api/v1/partner/access-passes/grants` | Service mesh + `mall.write` | Rewards grant (optional) |
| `POST` | `/api/v1/partner/access-passes/:ref/revoke` | Service mesh + `mall.write` | Rewards revoke (optional) |

---

## 10. Email outbox and scheduled jobs

### 10.1 Outbox worker

`AccessPassEmailOutboxService`:
- `enqueue(type, recipient, payload, dedupeKey)`.
- `@Cron(CronExpression.EVERY_MINUTE)` processor:
  - claim `pending` rows or stale `processing` rows (`updated_at < now - 2 min`),
  - send via `EmailService` (add `sendAccessPassCode` / `sendAccessPassRevoked`),
  - on success `sent`, `sent_at`;
  - on failure increment `attempts`, set `next_attempt_at` with exponential backoff, `failed` after `max_attempts`.
- Templates: `access-pass-code.hbs`, `access-pass-revoked.hbs` in `resources/email/templates/`.
- Code delivery context: code, plan name, duration, expiry, redemption URL, assigned email.
- Revocation context: plan name, reason, revoked date, support link.

### 10.2 Expiry sweep

`AccessPassExpiryService` with `@Cron(CronExpression.EVERY_HOUR)`:
- expire grants, codes, stale checkouts,
- log counts,
- clear relevant caches,
- optionally enqueue "pass expiring soon" notices (out of MVP).

Use `@nestjs/schedule`, already registered in `app.module.ts`.

---

## 11. Backend file plan

New module: `apps/mcom_mallAPI/src/resources/access-passes/`

```
access-passes.module.ts
entities/
  access-pass-plan.entity.ts
  access-pass-code.entity.ts
  access-pass-grant.entity.ts
  access-pass-grant-event.entity.ts
  access-pass-checkout.entity.ts
  access-pass-email-outbox.entity.ts
  access-pass-sync-event.entity.ts
enums/
  access-pass-source.enum.ts
  access-pass-status.enum.ts
  access-pass-code-status.enum.ts
  access-pass-checkout-status.enum.ts
  access-pass-outbox-status.enum.ts
dto/
  create-access-pass-plan.dto.ts
  update-access-pass-plan.dto.ts
  generate-codes.dto.ts
  redeem-code.dto.ts
  initiate-purchase.dto.ts
  confirm-purchase.dto.ts
  admin-grant.dto.ts
  revoke-grant.dto.ts
  list-grants.dto.ts
services/
  access-pass-plans.service.ts
  access-pass-codes.service.ts
  access-pass-grants.service.ts
  access-pass-purchase.service.ts
  access-pass-entitlement.service.ts
  access-pass-expiry.service.ts
  access-pass-email-outbox.service.ts
  access-pass-sync.service.ts
  access-pass-stats.service.ts
controllers/
  access-passes.controller.ts
  access-pass-admin.controller.ts
  access-pass-system.controller.ts
listeners/
  access-pass-payment.listener.ts
```

Modify:
- `src/app.module.ts` — register `AccessPassModule`; no change to guard order.
- `src/common/guards/subscription.guard.ts` — pass fallback + cache key.
- `src/resources/capability/interfaces/capability-config.interface.ts` — add `disabledNavIds?: string[]`.
- `src/resources/capability/capability.service.ts` — resolver fallback, usage source.
- `src/resources/capability/capability.controller.ts` — document new response fields.
- `src/resources/email/email.service.ts` — two new methods.
- `src/resources/plans/controllers/system-plan.controller.ts` — use shared schema constant (optional cleanup).
- `src/database/migrations/1800000000070-AddAccessPasses.ts` — all tables, enums, constraints, partial unique index.
- `src/database/seeds/` — optional seed with 2–3 example pass plans for local testing.

Do **not** modify `plans`, `plan_variants`, `memberships`, or `central_membership_grants` for MVP.

Dependency wiring:
- `AccessPassModule` imports `TypeOrmModule.forFeature([...entities, User])` and `PaymentsModule` (exports `PaymentOrchestratorService`, `McomWalletService`), `EmailModule`, `PlansModule` (for expiry helper only if reused).
- `CapabilityModule` imports `AccessPassModule` (or injects an exported token) to use the entitlement service.
- Watch for circular dependencies: `AccessPassModule` must not import `CapabilityModule`. Use `forwardRef` only if a new cycle appears.
- `SubscriptionGuard` is provided in `AppModule`; it can inject the exported `AccessPassEntitlementService` because `AccessPassModule` is imported there.

---

## 12. Frontend plan

### 12.1 Mall dashboard/store

- `apps/McomMall/service/access-passes/{api.ts,hooks.ts,types.ts}` — API client, React Query hooks, shared types.
- `apps/McomMall/app/access-passes/page.tsx` — public store/checkout page with plan comparison (single price/duration each), "Buy" and "Redeem code" actions.
- `apps/McomMall/app/dashboard/access-passes/page.tsx` — "My Pass": name, status, expiry, days remaining, features, quotas, disabled nav notice, renewal CTA.
- `apps/McomMall/app/dashboard/access-passes/redeem/page.tsx` — code form with explicit error states.
- `apps/McomMall/app/dashboard/access-passes/checkout/page.tsx` — provider selection (Stripe card, PayPal, MCOM Wallet), free-pass immediate success.
- Update `apps/McomMall/app/dashboard/subscription/page.tsx` to show plan first, pass as fallback, and both when both exist.
- `apps/McomMall/lib/menu-items.ts` — add `id` to every item; add "Access Pass" under account.
- `MenuContent`, `BottomNav`, `MobileDashboardHub` — filter by `disabledNavIds` from effective config.
- `apps/McomMall/service/system/hook.ts` — types for `source`, `expiresAt`, `daysRemaining`, `disabledNavIds`.

### 12.2 Admin

- `apps/McomMallAdmin/service/access-passes/{api.ts,hook.ts,types.ts}`.
- `apps/McomMallAdmin/app/admin/access-passes/page.tsx` — overview stats.
- `.../plans/page.tsx`, `.../plans/new/page.tsx`, `.../plans/[id]/page.tsx` — plan builder: price, duration, features, quotas, flags, nav ids, publish flags.
- `.../codes/page.tsx` — generator (count, max uses, expiry, assigned email, note), filters, revoke, resend, copy/export.
- `.../grants/page.tsx` — subscriber list, search, plan/status/source filters, revoke-with-reason dialog.
- Reuse `apps/McomMallAdmin/app/admin/plans/components/plan-schema.ts` patterns; extract a shared configuration editor if practical.
- Add the admin sidebar entry.

---

## 13. Central / Rewards integration details

### 13.1 Inbound Central webhook

- Route: `POST /api/v1/webhooks/access-pass`.
- `@Public()` at the JWT layer; verify HMAC with `verifyMcomWebhookSignature` (reuse `profile-sync/webhook-signature.ts`).
- Secret resolution: `MCOM_ACCESS_PASS_WEBHOOK_SECRET` → `MCOM_WEBHOOK_SECRET` → `MCOM_HMAC_SECRET`.
- Read `req.rawBody` (already populated in `main.ts`).
- Deduplicate `eventId` in `access_pass_sync_events`; return 200 `{duplicate:true}` for repeats.
- Claim the event row before processing; return 503 if another worker holds it (same pattern as `MembershipSyncService`).
- On permanent errors (unknown user, malformed payload) mark `failed` and return 200/422 so upstream stops retrying; on transient errors return 5xx.
- On success mark `applied`, store raw payload in grant metadata.

### 13.2 Grant/revoke semantics

- `access_pass.granted` / `membership.updated` with active package:
  - resolve user,
  - map plan,
  - grant/stack until `expiresAt`,
  - set `source='central'`, `transaction_id` from payload.
- `access_pass.revoked` / `expired` / `cancelled`:
  - revoke active grants matching the upstream namespace,
  - never touch `source IN ('purchase','code','admin')`,
  - enqueue revocation email.
- Unknown plan:
  - create hidden snapshot plan from payload,
  - grant against it,
  - log an admin alert with `external_plan_id` so it can be mapped later.

### 13.3 Rewards

- Optional phase: expose partner grant/revoke endpoints and emit `access_pass.granted`/`revoked` events.
- Reuse `ServiceAuthGuard`, `ServiceScopesGuard`, and `SERVICE_SCOPE_MALL_WRITE`.
- Idempotency on `externalRef`.

---

## 14. Security, concurrency, and idempotency checklist

- [ ] Code redemption uses `pessimistic_write` on the code row and a single transaction.
- [ ] Two parallel redemptions of a single-use code → exactly one 200, one 409.
- [ ] Purchase confirm locks the checkout row; duplicate confirm returns the same grant.
- [ ] Duplicate `payment.succeeded` webhook returns duplicate without double-granting.
- [ ] Free pass never calls MCOM Pay.
- [ ] Server resolves price, duration, and config from the plan row only.
- [ ] Restricted code binding is checked case-insensitively against email and exactly against user id.
- [ ] Admin/central routes are guarded and audited.
- [ ] HMAC verified against raw body, not re-serialized JSON.
- [ ] Central revoke is namespaced; it cannot touch local purchases.
- [ ] Grant snapshots are immutable; plan edits do not affect existing grants.
- [ ] All money columns use `moneyTransformer`; no float arithmetic.
- [ ] All expiry arithmetic is UTC.
- [ ] Reject `duration_days <= 0` and price `< 0` at DTO and DB check level.
- [ ] Rate-limit redemption attempts per user/IP to reduce code guessing.
- [ ] Do not leak whether a code exists to unauthenticated users; require JWT.

---

## 15. Migration and rollout

### 15.1 Migration

Two additive migrations:
- `1800000000070-AddAccessPasses.ts` creates the enum types, seven tables, foreign keys, indexes, the partial unique index for active grants and the check constraints.
- `1800000000071-AddAccessPassFulfilmentModes.ts` adds `access_pass_checkouts.fulfilment_mode` (`immediate` / `after_plan` / `code`) and `code_id`, defaulting existing rows to `immediate`.

Both `down()` methods drop in reverse order. No data backfill.

### 15.2 Rollout

1. Add env `FEATURE_ACCESS_PASSES` to `FEATURE_FLAG_KEYS` (default `false`).
2. Ship schema + read-only resolver behind the flag.
3. Enable admin catalogue/code/grant endpoints.
4. Enable user redemption and free passes.
5. Enable paid purchases.
6. Enable Central sync.
7. Enable UI nav/store entry.
8. Monitor grants, failed redemptions, outbox backlog, and payment failures.

The flag guards controller availability and nav visibility, not the resolver; the resolver can be enabled early because it is inert without grants.

---

## 16. Phased implementation plan

### Phase 0 — Decisions and contracts (0.5–1 day)

- Confirm account scope = user.
- Confirm pass config uses Mall's existing quota/flag keys.
- Confirm precedence: local plan → Central grant → trial → access pass.
- Confirm MVP includes: catalogue, codes, grants, redemption, admin grant, free pass, capability integration, expiry sweep, outbox.
- Confirm paid purchase and Central sync are Phase 2/3, not blockers for Phase 1.

**Exit:** signed-off decisions; shared config type and nav id list agreed.

### Phase 1 — Schema, catalogue, grants, resolver (3–5 days)

- Migration + entities + enums.
- Plan CRUD service/controller (admin).
- Grant service with stacking, snapshot, revoke, grant-event ledger.
- Entitlement service + capability fallback.
- `/access-passes/me`, `/access-passes/plans`, `/access-passes/schema`.
- Admin grant + revoke.
- Unit tests for stacking, expiry, revocation, resolver precedence.

**Exit:** an admin can create a pass plan and grant it; the user's product/service/coupon quotas change without any payment or code.

### Phase 2 — Codes, redemption, email outbox (3–4 days)

- Code entity + generation + batch + filters + revoke/resend.
- Row-locked redemption with explicit errors.
- Email outbox + templates + cron processor.
- Admin codes UI.
- User redeem UI.
- Tests: binding, multi-use, exhaustion, concurrent redeem, email retry.

**Exit:** a generated code grants a pass; two simultaneous redemptions yield one success; code and revocation emails are delivered durably.

### Phase 3 — Paid purchase and free pass (3–5 days)

- Checkout entity + initiate/confirm endpoints.
- Orchestrator integration for stripe/paypal/mcom_wallet.
- Free-pass bypass.
- `MCOM_PAY_PURCHASE_PAID` listener + idempotent fulfilment.
- Store/checkout UI and provider handling.
- Tests: free path never calls provider, double confirm, duplicate webhook, wallet-linking error.

**Exit:** a paid pass is granted exactly once from both browser confirm and webhook; a free pass is immediate.

### Phase 4 — Central/Rewards sync + expiry job (2–4 days)

- HMAC webhook + dedupe table + claim.
- Plan mapping by external id/slug/name.
- Hidden snapshot plan creation.
- Namespaced revoke.
- Optional partner grant/revoke endpoints.
- Hourly expiry sweep for grants/codes/checkouts.
- Tests: dedupe, unknown plan, cancellation only affects Central grants, expired pass denies at read time.

**Exit:** a Central membership bundle grants and revokes a Mall pass without touching local purchases.

### Phase 5 — UI polish, nav enforcement, analytics (3–4 days)

- Mall "My Pass" panel, subscription page fallback, nav filtering.
- Admin overview/stats, filters, bulk code export.
- Usage endpoint includes source/days/limits.
- Empty/error/loading states; upgrade/renew CTAs.
- Manual QA across roles (customer/owner/admin).

**Exit:** user can see pass status, limits, and expiry; hidden nav items disappear; admin can operate the catalogue end-to-end.

### Phase 6 — Hardening (2–3 days)

- Concurrency e2e tests, time-boundary tests, webhook replay tests.
- Observability: structured logs, counters, outbox alert.
- Rate limiting for redemption.
- Documentation for ops: how to map an unknown Central plan, how to replay failed events, how to resend codes.

---

## 17. Test plan

### Unit

- `access-pass-grants.service.spec.ts`
  - first grant starts now, expires now + duration.
  - same plan renewal extends from current expiry.
  - renewal after expiry starts now.
  - different plan creates a second grant.
  - plan deactivation does not affect grants.
  - revoke marks status/reason/audit; effective resolver falls back to another plan.
- `access-pass-codes.service.spec.ts`
  - not found, inactive plan, not code-redeemable, expired, exhausted, revoked, restricted to another user/email.
  - multi-use increments and exhausts at `maxUses`.
  - assigned email with no account remains valid.
- `access-pass-purchase.service.spec.ts`
  - price 0 skips orchestrator.
  - confirm twice returns same grant.
  - failed payment does not grant.
  - wallet without `centralUserId` returns the standard error.
- `access-pass-entitlement.service.spec.ts`
  - membership wins over pass.
  - pass used when membership absent/expired.
  - expired pass returns null at read time.
  - latest expiry wins across plans.
- `access-pass-sync.service.spec.ts`
  - dedupe on event id.
  - map by id/slug/name.
  - unknown plan creates hidden snapshot.
  - revoke only touches `source='central'` namespace.
- `access-pass-expiry.service.spec.ts`
  - only expired rows change; counts logged; caches cleared.

### Integration / e2e (existing `test:e2e` harness)

- Parallel redemption of one single-use code (Promise.all) → one grant.
- Parallel confirm of one checkout → one grant.
- Replayed `payment.succeeded` webhook → one grant.
- Expiry boundary: grant with `expiresAt = now + 1s`, wait, read-time check denies before sweep; sweep then marks expired.
- UTC/DST boundary for `durationDays`.
- Free pass purchase creates no MCOM Pay charge.

### Manual QA

- Admin creates plan, generates 100 codes, exports, revokes one, resends one.
- Owner buys free pass, sees quotas change, sees nav hidden.
- Owner redeems code bound to their email; another owner gets a clear error.
- Paid Stripe/PayPal/wallet happy path and cancel path.
- Central webhook grant/cancel with a local purchase present.
- Pass expires while user is logged in; next write is denied.

---

## 18. Open decisions to confirm before coding

1. **Account scope:** user-level (recommended, matches Mall) or business-level? If business-level, add `business_id` to grants/checkouts and resolve via the owner's business.
2. **Pass vs trial precedence:** should an active trial outrank a pass (recommended, consistent with current trial-as-access) or should a pass outrank a trial?
3. **Paid purchases in MVP:** include Stripe/PayPal/wallet now, or ship catalogue/code/admin/free first and add payment in Phase 3?
4. **Central integration in MVP:** is there an existing Central access-pass payload/contract to target, or should we define it?
5. **Rewards issuance:** must Rewards be able to grant Mall passes, or is Central the only upstream?
6. **Plan edit propagation:** confirm "future grants only" for MVP; propagation to existing holders is a later admin action.
7. **Unknown Central plan fallback:** if the payload has no configuration, should we (a) reject for manual mapping, or (b) create a permissive snapshot? Recommendation: (b) only when a config is supplied; otherwise reject with an actionable error.

---

## 19. Definition of done

- [ ] Admin can create/deactivate pass plans with validated quotas, flags, and nav ids.
- [ ] Admin can generate, list, filter, revoke, and resend codes.
- [ ] Admin can grant/revoke passes with reason and audit trail.
- [ ] User can buy a pass (free and paid), redeem a code, and see "My Pass".
- [ ] A pass satisfies the subscription guard and capability checks.
- [ ] Same-plan renewals stack; different plans coexist; latest expiry wins.
- [ ] Expired/revoked passes deny access immediately at read time.
- [ ] Hourly sweep expires grants and codes; stale checkouts expire.
- [ ] Code delivery and revocation emails are durable and retried.
- [ ] Central grants/revocations are HMAC-verified, deduplicated, and namespaced.
- [ ] `disabledNavIds` hides dashboard navigation.
- [ ] Concurrency, idempotency, and time-boundary tests pass.
- [ ] No existing membership, plan, or payment behavior regresses.
