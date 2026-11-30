# MCOM Central Access Pass → MCOM Mall Integration Plan

Status: **Proposal**
Target repos: `mcom-mall` and `central-hub-solution`
Protocol: `PlatformEntitlement` v2026-10-01

## 1. Goal

A business buys an MCOM Mall access pass **through MCOM Central** (either a
standalone central-hub access pass, or an access pass bundled with other
platforms). When that business signs in to MCOM Mall:

1. Mall must know **which Mall access pass** was bought.
2. Mall must know the pass **ID, name, expiry, quotas and feature flags**.
3. Mall must **materialise** that pass locally so existing enforcement
   (`SubscriptionGuard`, `CapabilityService`, navigation, listing quotas) works.
4. Mall must **revoke/expire** it when Central says it is no longer active.
5. Mall must never confuse a Central membership bundle with a Central access
   pass.

## 2. Recommended architecture (short version)

Use **pull-on-login + periodic revalidation** as the source of truth. Central
already returns everything needed in the SSO token exchange:

- `user.entitlement` — authoritative access decision.
- `user.packages` — every platform package, including `planType: "ACCESS"`
  access-pass packages with `externalPlanId` and `expiresAt`.

Mall should reconcile those packages into its existing local
`access_pass_grants` table with `source = "central"`. A webhook can be added
later as an acceleration signal, but it is **not required** for the first
working version.

**Why pull first:** in `central-hub-solution`, access-pass purchase provisioning
(`apps/backend/src/access/access.service.ts`, `provisionPackagesTx`) updates
`PlatformPackage` but does **not** currently dispatch a package webhook. The
login response and entitlement introspection are therefore the reliable
integration points today.

## 3. Current state audit

### Already implemented in Mall (reuse)

| Area | Where | Notes |
|---|---|---|
| SSO code exchange | `apps/mcom_mallAPI/src/resources/sso/sso.service.ts` | Reads `entitlement`, denies when `hasAccess=false`, introspects when missing |
| Central HTTP client | `apps/mcom_mallAPI/src/resources/sso/mcom-central.service.ts` | Entitlement introspection + legacy package lookup |
| Access pass grant ledger | `apps/mcom_mallAPI/src/resources/access-passes/` | Positive, extensions, revocation, audit events, expiry sweep |
| `source: "central"` enum | `access-passes/enums/access-pass.enums.ts` | Already modelled |
| `external_plan_id` on plans/grants | `access-pass-plan.entity.ts`, `access-pass-grant.entity.ts` | Mapping field already present |
| Sync-event dedupe table | `access-pass-sync-event.entity.ts` | Table exists but **no service/controller uses it** |
| Pass fallback in guard | `common/guards/subscription.guard.ts` | Local plan → pass → Central |
| Capability resolution | `resources/capability/capability.service.ts` | Uses local grant snapshot for quotas/flags |
| Pass UI | `apps/McomMall/app/dashboard/access-passes/page.tsx` | Already renders `source === "central"` |
| Admin pass builder | `apps/McomMallAdmin/app/admin/access-passes/new/page.tsx` | Has `externalPlanId` input |
| Public catalogue | `GET /api/v1/access-passes/plans` | Returns active/public plans |

### Gaps

1. **Central packages are never written to `access_pass_grants`.** A user can
   log in and access the dashboard through the guard's Central fallback, but
   `/access-passes/me` shows nothing and Central quotas/flags are not enforced.
2. **Local access passes are not considered during SSO denial.** In
   `sso.service.ts`, the pre-check only looks at `Membership`. A business with
   a valid local access pass but no Central access can be denied at login.
3. **No revalidation after purchase.** If a user buys on Central while already
   signed in, Mall does not see the new pass until a new login or cache expiry.
4. **No catalogue contract for Central.** Mall's public catalogue returns the
   local UUID as `id`; Central stores that UUID as `externalPlanId`
   (`AdminAccessEditor` uses `selectedPlan.id`). This works until the Mall DB is
   reset or the plan is recreated, then old bundles point to a dead UUID.
5. **No inbound access-pass webhook.** `access_pass_sync_events` is unused.
   Central also does not dispatch access-pass package events today.
6. **No same-plan conflict policy.** `access_pass_grants` allows only one active
   grant per `(user_id, plan_id)`. A Central pass and a locally purchased pass
   for the same plan cannot coexist as separate rows.
7. **The UI has no source explanation.** `source: "central"` is rendered as the
   badge text `"Central"`; it should say "Bought via MCOM Central" and show the
   expiry.

## 4. Verified Central-side contract

These facts drove the design:

- SSO token exchange returns `user.entitlement` **and** `user.packages`
  (`apps/backend/src/auth/sso.service.ts`, `buildSsoUserPayload`).
- Access-pass packages are created with:
  - `planType: "ACCESS"`
  - `externalPlanId` = the ID selected in the Central access-plan editor
  - `status: "active"`
  - `expiresAt` = activation date + bundled duration
  - `limits` = flattened quotas/feature flags from the Mall catalogue
- Central's access-plan editor currently sends
  `externalPlanId: selectedPlan.id` (`apps/frontend/src/pages/AdminAccessEditor.tsx`).
- Central's catalogue loader (`access-pass-catalog.service.ts`) normalises each
  entry and preserves `id`; therefore the Mall catalogue endpoint must publish a
  **stable ID** in `id`.
- Access-pass purchase does not call `webhookDispatcher.dispatchPackageEvent`.
- Central's `membership.updated` webhook is separate and already handled by
  `resources/membership-sync/`.

## 5. Target flow

```
Mall admin publishes access pass (stable externalPlanId)
        ↓
Console points app.metadata.accessPassPlansEndpoint at Mall catalogue
        ↓
Central admin bundles that pass into a central access pass
        ↓
Business buys the central pass
        ↓
Central provisions PlatformPackage(planType=ACCESS, externalPlanId, expiresAt)
        ↓
Business SSO login → Mall receives entitlement + packages
        ↓
Mall reconciles package → local AccessPassGrant(source=central)
        ↓
SubscriptionGuard / CapabilityService / /access-passes/me use the local grant
        ↓
Central revoke/expiry → next login or revalidation revokes the central grant
```

## 6. Design decisions

### 6.1 Publish stable IDs to Central

Add a dedicated catalogue endpoint for Central instead of reusing the storefront
one:

```http
GET /api/v1/access-passes/catalogue
x-mcom-solution-api-key: <app api key>
```

Response:

```json
{
  "success": true,
  "data": [
    {
      "id": "mall-7day-pass",
      "externalPlanId": "mall-7day-pass",
      "name": "7-Day Mall Pass",
      "slug": "mall-7day-pass",
      "description": "Seven days of full storefront access",
      "price": 9.99,
      "currency": "GBP",
      "durationDays": 7,
      "features": [],
      "configuration": {
        "quotas": { "maxProducts": 50, "allowServiceListing": true },
        "featureFlags": { "advancedAnalytics": false },
        "disabledNavIds": []
      },
      "isActive": true,
      "purchaseEnabled": true,
      "codeRedemptionEnabled": true
    }
  ]
}
```

Rules:

- `id` **must** be the stable ID Central stores (`externalPlanId || slug`).
- Central's normaliser reads `data` and keeps `id`, so no Central code change is
  needed for the catalogue itself.
- Guard the endpoint with `McomSolutionAuthGuard` and `@Public()` (same pattern
  as `system-plan.controller.ts`). Keep the existing public `/plans` for the
  Mall storefront.
- In Mall Admin, auto-fill `externalPlanId` from the slug and make it required
  for plans intended for Central. Existing plans without it continue to map by
  UUID/slug/name.

### 6.2 One sync service owns all Central pass writes

Create `CentralAccessPassSyncService` in the access-pass module. Everything
that turns a Central package into a local grant goes through it:

- SSO login callback
- entitlement revalidation in `SubscriptionGuard`
- `GET /access-passes/me`
- optional webhook

This prevents four different code paths from inventing their own mapping rules.

### 6.3 Mapping order

Resolve the Central package to a local `AccessPassPlan` in this exact order:

1. `externalPlanId` matches `AccessPassPlan.id` (UUID).
2. `externalPlanId` matches `AccessPassPlan.externalPlanId`.
3. `externalPlanId` matches `AccessPassPlan.slug`.
4. Exact case-insensitive `packageName` matches `AccessPassPlan.name`, but only
   when it resolves to one row.
5. No match → create a hidden **snapshot plan** from the package:
   - `name` = `package.packageName`
   - `slug` = `central-snapshot-<sanitised externalPlanId or packageId>`
   - `durationDays` = computed from `expiresAt - now` (minimum 1 day)
   - `configuration` = `{ quotas: package.limits ?? {}, featureFlags: {}, disabledNavIds: [] }`
   - `isActive=false`, `purchaseEnabled=false`, `codeRedemptionEnabled=false`,
     `visibility=hidden`, `isSnapshot=true`, `externalPlanId=...`
   - grant against it and log `CENTRAL_PACKAGE_UNMAPPED`.

Because the new catalogue publishes stable IDs, step 2 will be the normal path
for new bundles. Steps 1 and 3 handle legacy bundles created before this change.

### 6.4 Which packages are access passes?

A Central package is an access pass **only if both**:

- `package.platform` matches Mall (client id / slug / display name / alias), and
- `package.planType === "ACCESS"` **or** `package.externalPlanId` resolves to a
  local access-pass plan.

Do **not** materialise packages with `planType: "MEMBERSHIP_INCLUDED"` or
packages that only map to Mall membership plans. Those are handled by the
existing `membership.updated` flow.

Note: Central may label an access-pass package as `source: "membership"` when a
membership also covers Mall (see protocol note). The reliable discriminator is
`planType === "ACCESS"` plus the local plan mapping.

### 6.5 Grant / extend / revoke semantics

For each active Mall access-pass package:

- `source = AccessPassSource.CENTRAL`
- `transactionId = "CENTRAL-<central packageId>"`
- `externalPlanId = package.externalPlanId`
- `expiresAt = package.expiresAt` (fallback: now + local plan duration)
- `metadata = { centralPackageId, centralPlanType, centralSource, syncedAt }`
- Skip if `expiresAt <= now`.
- Repeated login with the same expiry must be a no-op (no duplicate audit rows).
- A later `expiresAt` extends the same grant.
- A cancelled/expired/missing package revokes **only** grants where
  `source = central` and `transactionId` matches the Central namespace.

Never revoke grants whose source is `purchase`, `code` or `admin`.

### 6.6 Same-plan conflict policy (important)

`access_pass_grants` currently has:

```sql
UNIQUE (user_id, plan_id) WHERE status = 'active'
```

That means a local purchase and a Central pass for the **same plan** cannot both
have active rows.

**MVP policy:**

- If the existing active grant for the plan is Central → extend/reconcile it.
- If the existing active grant is local (`purchase`/`code`/`admin`) → leave it
  untouched and mark the Central pass as `satisfiedByLocalGrant`.
- If the local grant is already past `expiresAt` but still `status=active`,
  mark it expired first, then materialise the Central grant if it is still
  valid. This avoids an access gap after a local pass ends.

This keeps local purchases authoritative and prevents Central revocation from
touching a local entitlement.

**Optional later phase (only if dual same-plan stacking is a hard business
requirement):** add an `entitlement_namespace` column (`local` / `central`) and
change the unique index to
`(user_id, plan_id, entitlement_namespace) WHERE status='active'`. The resolver
already chooses the latest-expiring grant, so both can coexist safely.

### 6.7 Central is still the access authority

Local materialisation is a projection for quotas/UI. The login decision is still
`entitlement.access.hasAccess`.

- `hasAccess=false` → deny unless a **valid local** membership or local access
  pass exists (see 6.8).
- `hasAccess=true` but no package list → allow login; no local pass is created
  (e.g. trial or membership-only access).
- Sync failure → log and continue login. Never let a Mall DB/network failure
  turn a valid Central entitlement into a denial.

### 6.8 Fix SSO local pre-check

In `processSsoUser`, the current pre-check only looks at `Membership`. Change it
to resolve **both**:

- `MembershipService.resolveEffectiveMembership(userId)`
- `AccessPassEntitlementService.getEffectivePass(userId)`

If either is active, synthesise a `DIRECT_PACKAGE` entitlement (or at minimum
do not deny) before evaluating Central's denial. This fixes the case where a
user has a Mall-bought pass but Central has no record of Mall access.

## 7. Implementation phases

### Phase 0 — Configuration and stable IDs (0.5 day)

- [ ] Add `externalPlanId = slug` to seeded Mall access-pass plans.
- [ ] In `McomMallAdmin` pass builder, default/auto-fill `externalPlanId` from
      the slug and document that it must be stable.
- [ ] Add the Mall API URL to environment documentation.
- [ ] No database migration.

### Phase 1 — Central catalogue contract (0.5–1 day)

- [ ] Add `AccessPassCatalogueController`:
      `GET /api/v1/access-passes/catalogue`.
- [ ] Reuse `AccessPassPlansService` but map output so `id` is
      `externalPlanId || slug || id`.
- [ ] Guard with `McomSolutionAuthGuard`; verify `MCOM_SOLUTION_API_KEY` matches
      the app API key Central sends in `x-mcom-solution-api-key`.
- [ ] In Console → app → Configuration, set
      `accessPassPlansEndpoint` to
      `http://localhost:<mall-api-port>/api/v1/access-passes/catalogue`.
- [ ] Verify Central's admin access editor lists the Mall plans and stores the
      stable ID.

### Phase 2 — Sync service + SSO materialisation (2–3 days)

- [ ] Add `resources/access-passes/central/`:
  - `central-access-pass.mapper.ts` — platform match, package filter, plan
    resolution, snapshot creation.
  - `central-access-pass-sync.service.ts` — `reconcileForUser`, `reconcileFromLogin`.
  - `central-access-pass.types.ts` — package/entitlement contracts.
- [ ] Add `AccessPassGrantsService.reconcileCentralGrant(...)` and
      `revokeCentralGrants(...)` with row locking and audit events.
- [ ] Update `AccessPassEntitlementService.getMe` to include `externalPlanId`
      and the Central package id in the view.
- [ ] In `SsoService.processSsoUser`, after local identity resolution and before
      token creation:
  - call `reconcileFromLogin({ localUserId, centralUserId, entitlement, packages })`
  - use `tokenData.user.packages` (the token-exchange response already contains
    it)
  - only for `role`/`profileType` `BUSINESS` / owner (merchant pass); expand
    later if customers can hold passes.
- [ ] Add `accessPasses` to the SSO callback response for immediate UI display.
- [ ] Update the local pre-check as described in 6.8.
- [ ] Wrap sync in `try/catch`: log `central_access_pass.sync_failed`, continue.

### Phase 3 — Revalidation + UI (1–2 days)

- [ ] Extend `McomCentralService` with `getEntitlementSnapshot(userId)` that
      returns the full Central response (`entitlement`, `packages`, `membership`)
      using the existing Bearer/HMAC + `X-API-Key` paths.
- [ ] Add a 2–5 minute sync cache keyed by local user / Central user.
- [ ] Call `reconcileForUser` before the local checks in `SubscriptionGuard`
      when `centralUserId` exists and the cache is cold. Keep fail-open on
      Central outage.
- [ ] Call `reconcileForUser` at the start of `GET /access-passes/me` so an
      already-signed-in user sees a pass bought minutes ago.
- [ ] Update the Mall pass page:
  - label `central` as “Bought via MCOM Central”
  - show plan name, Central package id, expiry and days remaining
  - when `satisfiedByLocalGrant`, show a small note: “Your local plan already
    covers this pass.”
- [ ] Update the membership/subscription page to show pass access as a valid
      source with its expiry and an upgrade link when it ends.

### Phase 4 — Optional webhook acceleration (2–3 days)

Only needed if near-real-time revocation while a user is signed in is required.

Mall side:

- [ ] Extend the generic `McomWebhookController` (or add an event router) to
      verify HMAC once and dispatch:
  - `package.created` / `package.renewed` → reconcile that package
  - `package.cancelled` / `package.expired` → revoke matching Central grant
  - unknown events → clear cache, return 200
- [ ] Use `access_pass_sync_events` for `eventId` dedupe.
- [ ] Resolve the local user by `data.mcomUserId`, then email, then business id.
- [ ] Return 200 for permanent failures (unknown user, unsupported event) so
      Central stops retries; return 5xx for transient failures.

Central side:

- [ ] After `provisionPackagesTx` commits in `access.service.ts`, dispatch
      `package.created` / `package.renewed` for each provisioned bundle using
      `webhookDispatcher.dispatchPackageEvent`.
- [ ] On access-pass cancellation/expiry, dispatch `package.cancelled` /
      `package.expired` for the bundle package.
- [ ] Keep the existing `webhookUrl` as the target; do not require a new
      per-event endpoint.

If Phase 4 is deferred, login + `SubscriptionGuard` + `/access-passes/me`
revalidation already cover correctness within the cache window.

### Phase 5 — Tests, rollout, hardening (2–3 days)

See sections 9–11.

## 8. File-level change list

### `mcom-mall` backend

| File | Change |
|---|---|
| `apps/mcom_mallAPI/src/resources/access-passes/controllers/access-pass-catalogue.controller.ts` | **New** Central catalogue endpoint |
| `.../access-passes/central/central-access-pass.mapper.ts` | **New** platform/plan mapping + snapshot creation |
| `.../access-passes/central/central-access-pass-sync.service.ts` | **New** login/revalidation push into grants |
| `.../access-passes/access-passes.module.ts` | Register/export new provider + controller |
| `.../access-passes/services/access-pass-grants.service.ts` | Add central reconcile/revoke helpers |
| `.../access-passes/services/access-pass-entitlement.service.ts` | Expose `externalPlanId`, Central package metadata |
| `.../sso/sso.service.ts` | Reconcile packages on login; fix local pass pre-check |
| `.../sso/mcom-central.service.ts` | Add full entitlement snapshot method |
| `.../common/guards/subscription.guard.ts` | Reconcile Central pass on cache miss |
| `.../sso/mcom-webhook.controller.ts` | Optional event router (Phase 4) |
| `.../access-passes/controllers/access-passes.controller.ts` | Reconcile before `GET /me` |
| Migration | None required for MVP; optional index change in Phase 5 |

### `mcom-mall` frontend

| File | Change |
|---|---|
| `apps/McomMall/app/dashboard/access-passes/page.tsx` | “Bought via MCOM Central” + package/expiry details |
| `apps/McomMall/app/dashboard/subscription/page.tsx` | Show pass source and expiry |
| `apps/McomMall/app/auth/callback/page.tsx` | Store `accessPasses` from callback if added |
| `apps/McomMallAdmin/app/admin/access-passes/new/page.tsx` | Auto-fill/require stable `externalPlanId` |

### `central-hub-solution` (optional/minimal)

| File | Change |
|---|---|
| `apps/frontend/src/pages/AdminAccessEditor.tsx` | Prefer `selectedPlan.externalPlanId ?? selectedPlan.id` |
| `apps/backend/src/access/access.service.ts` | Optional webhook dispatch after provisioning (Phase 4) |

## 9. API / contract details

### 9.1 SSO callback response addition

```json
{
  "auth": { "accessToken": "...", "refreshToken": "..." },
  "entitlement": { "...": "PlatformEntitlement" },
  "accessType": "DIRECT_PACKAGE",
  "planId": "mall-7day-pass",
  "planName": "7-Day Mall Pass",
  "accessPasses": [
    {
      "planId": "mall-7day-pass",
      "planName": "7-Day Mall Pass",
      "source": "central",
      "status": "active",
      "externalPlanId": "mall-7day-pass",
      "centralPackageId": "pkg_123",
      "expiresAt": "2026-12-07T12:00:00.000Z",
      "quotas": { "maxProducts": 50 }
    }
  ]
}
```

### 9.2 `GET /api/v1/access-passes/me`

Keep the current shape; add Central metadata:

```json
{
  "hasAccess": true,
  "source": "access_pass",
  "pass": {
    "id": "grant_uuid",
    "planId": "plan_uuid",
    "externalPlanId": "mall-7day-pass",
    "planName": "7-Day Mall Pass",
    "source": "central",
    "status": "active",
    "expiresAt": "2026-12-07T12:00:00.000Z",
    "daysRemaining": 7,
    "quotas": { "maxProducts": 50 },
    "centralPackageId": "pkg_123"
  },
  "passes": []
}
```

### 9.3 Optional webhook payload

Central's `dispatchPackageEvent` already produces this shape:

```json
{
  "event": "package.created",
  "platform": "mcom-mall",
  "timestamp": "2026-11-30T12:00:00.000Z",
  "data": {
    "packageId": "pkg_123",
    "mcomUserId": "usr_123",
    "externalPlanId": "mall-7day-pass",
    "packageName": "7-Day Mall Pass",
    "planType": "ACCESS",
    "status": "active",
    "billingCycle": "One-time",
    "amount": 0,
    "currency": "GBP",
    "expiresAt": "2026-12-07T12:00:00.000Z",
    "limits": { "maxProducts": 50 }
  }
}
```

Signature: `X-Mcom-Webhook-Signature` HMAC-SHA256 over the raw body, verified
with `verifyMcomWebhookSignature` from `profile-sync/webhook-signature.ts`.

## 10. Edge cases to handle explicitly

| Case | Expected behaviour |
|---|---|
| Central pass + Central membership includes Mall | Entitlement says `PAID_MEMBERSHIP`; still materialise `planType=ACCESS` packages so the pass is visible |
| Central pass + local Mall purchase for same plan | Local grant wins; do not overwrite; Central pass marked `satisfiedByLocalGrant` |
| Central pass renewed to a later expiry | Extend existing Central grant; write one `EXTENDED` audit row |
| Central pass cancelled | Revoke only `source=central` grant; local grants untouched |
| Central pass expired | Read-time resolver ignores it immediately; sweeper marks it expired |
| Central package unknown to catalogue | Create hidden snapshot plan, grant, log admin alert |
| Central unreachable during login | Allow login if local entitlement exists; otherwise preserve current fail behaviour |
| Central unreachable during guard | Fail open after local checks (existing behaviour) |
| Repeated login / webhook replay | No duplicate grants or audit rows |
| Out-of-order webhook (old grant after revoke) | Compare `eventId`/timestamp and ignore stale events |
| Customer/shopper signs in | No merchant pass sync; only business/owner roles |
| Pass bought while already signed in | `/access-passes/me` and guard revalidation pick it up within cache TTL |
| Plan deleted from Mall catalogue | Existing grant snapshot still works; mapping falls back to snapshot |

## 11. Testing plan

### Unit

- Mapper:
  - stable external ID, UUID, slug, exact name resolution
  - platform aliases (`MCOM Mall`, `mall`, `mcom-mall`)
  - `planType=ACCESS` accepted; `MEMBERSHIP_INCLUDED` ignored
  - unknown plan creates snapshot
  - cancelled/expired package ignored
- Sync:
  - idempotent repeated package
  - later expiry extends
  - missing package revokes Central only
  - local same-plan grant is preserved
- SSO:
  - Central `DIRECT_PACKAGE` creates local grant
  - Central `PAID_MEMBERSHIP` does not create an access pass
  - local access pass prevents denial when Central has no access
  - sync failure does not block login
- Guard:
  - Central pass gives capabilities/quotas after sync
  - cached decision respects pass expiry
  - Central outage fails open
- Webhook (if Phase 4):
  - valid/invalid signature
  - duplicate event id
  - apply/revoke routing
  - stale event ignored

### Integration / e2e

Extend the existing Nest e2e harness with a mocked Central:

1. Mock token exchange returning entitlement + `packages`.
2. Assert local `access_pass_grants` row has `source=central`, correct expiry.
3. Call `GET /access-passes/me` and assert the pass is visible.
4. Call a protected merchant route and assert quota enforcement uses the pass.
5. Re-login with the package removed and assert the Central grant is revoked.
6. Re-login with a local purchase for the same plan and assert it is untouched.

### Manual QA with running dev servers

1. Mall admin creates a plan with `externalPlanId = mall-7day-pass`.
2. Console app config points at `/api/v1/access-passes/catalogue`.
3. Central admin opens the access-plan editor and sees the Mall plan.
4. Bundle the Mall plan into a central access pass and publish it.
5. Sign in as a business on Central, buy the pass.
6. Sign in to Mall and confirm:
   - `/dashboard/access-passes` shows “Bought via MCOM Central”
   - plan name, expiry and days remaining match Central
   - quota-limited actions respect the pass
7. Cancel/expire the Central pass, re-login, confirm access is removed.
8. Buy the same plan locally and confirm a Central revocation does not remove
   the local grant.

## 12. Configuration checklist

- [ ] `SSO_CLIENT_ID=mcom-mall`
- [ ] `MCOM_SOLUTIONS_BACKEND_URL` points at Central
- [ ] `MCOM_CLIENT_API_KEY` (or `MCOM_API_KEY`) matches the app API key in
      Console for entitlement introspection
- [ ] `MCOM_HMAC_SECRET` matches the app's HMAC secret in Console
- [ ] Console `accessPassPlansEndpoint` points at Mall's catalogue endpoint
- [ ] Console `webhookUrl` remains the generic Mall webhook endpoint
      (`/api/v1/webhooks/mcom`) if Phase 4 is implemented
- [ ] Mall access-pass plans have stable `externalPlanId` values
- [ ] `MALL_CENTRAL_ACCESS_PASS_SYNC_ENABLED=true` feature flag (recommended)

## 13. Rollout strategy

1. Ship the catalogue endpoint and stable IDs first. No behaviour change.
2. Enable the feature flag in staging.
3. Verify one Central bundle end-to-end.
4. Enable login-time sync in production. Existing users are reconciled lazily
   on next login; no backfill migration is required.
5. Observe for one week before enabling webhook-driven revocation.
6. If same-plan dual ownership becomes necessary, ship the optional unique-index
   migration separately.

## 14. Observability

Log (without tokens or secrets):

- `central_access_pass.package_received` — package id, externalPlanId, expiry
- `central_access_pass.granted` / `extended` / `revoked`
- `central_access_pass.satisfied_by_local`
- `central_access_pass.unmapped_plan` — alert on snapshots
- `central_access_pass.sync_failed` — reason, user id

Suggested metrics:

- packages received per login
- grants created/extended/revoked
- sync duration and failure rate
- snapshots created (should stay near zero)

## 15. Open decisions

1. **Same-plan stacking:** MVP policy (local wins) vs optional namespace column
   for true coexistence.
2. **Revocation email:** should Central revocation send the existing
   access-pass revocation email? Default recommendation: yes only when access
   is actually lost.
3. **Quotas source of truth:** use the local plan snapshot (recommended) or
   Central's `package.limits` when they differ. The snapshot is reproducible and
   already enforced by `CapabilityService`.
4. **Webhook timing:** required for real-time revocation or acceptable within
   the 5-minute revalidation window?
5. **Customer passes:** should customers/shoppers ever hold Mall access passes?
   Current plan limits sync to business/owner roles.

## 16. Definition of done

- [ ] Central can read Mall's stable access-pass catalogue.
- [ ] A Central bundle can include a Mall access pass.
- [ ] Buying the bundle provisions a Mall `PlatformPackage` and, on login, a
      local `AccessPassGrant(source=central)`.
- [ ] `/dashboard/access-passes` shows the pass, its source, plan ID and expiry.
- [ ] `SubscriptionGuard` and `CapabilityService` enforce the pass quotas.
- [ ] Cancelling/expiring the Central pass removes Central-granted access only.
- [ ] Local Mall purchases/codes/admin grants are never touched by Central sync.
- [ ] Repeated logins/webhooks are idempotent.
- [ ] Unit and e2e tests cover mapping, sync, revocation and the local-vs-Central
      conflict.
- [ ] No secrets or tokens are logged.
