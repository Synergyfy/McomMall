# Quota, Capability Toggles & Downgrade Locking — Implementation Plan

## 1. Goal

Extend plan and access-pass configuration so an admin can, per entitlement:

1. Turn a resource on or off (`allow…`).
2. Set how many of that resource the business can create (`max…`).
3. Mark that limit as unlimited.
4. See every resource consistently: products, services, coupons, vouchers, gift cards, loyalty programmes, featured listings, images per listing, and imported promotional products/services.

Then, on the business dashboard:

- A disabled resource is faded in navigation and its page shows a clear upgrade prompt.
- An allowed resource shows usage such as **“2 of 4 coupons used”**.
- A downgrade never deletes data. It **locks** the oldest items beyond the new limit.
- Locked items stay visible to the owner, faded and read-only, but disappear from the marketplace, public storefront, search, cart, checkout, and any public detail page.
- Upgrading unlocks items again automatically.

The key design rule: **quota state is computed and enforced by the backend; the dashboard only renders what the backend reports.** The public side must never rely on the frontend hiding something.

---

## 2. What exists today

| Area | Current state | Gap |
|---|---|---|
| Capability schema | `apps/mcom_mallAPI/src/common/capability/capability-schema.ts` | Only resource toggles for products/services |
| Capability service | `apps/mcom_mallAPI/src/resources/capability/capability.service.ts` | Usage counts exist for products, services, gift cards, coupons, loyalty; no vouchers, no promotional imports |
| Plan DTO | `apps/mcom_mallAPI/src/resources/plans/dto/create-plan.dto.ts` | `@Min(0)` on every max quota, so `-1` unlimited is rejected for plans |
| Access-pass DTO | `apps/mcom_mallAPI/src/resources/access-passes/dto/access-pass-configuration.dto.ts` | Already accepts `-1` |
| Admin plan builder | `apps/McomMallAdmin/app/admin/plans/components/VariantColumn.tsx` | Plain number inputs, two toggles only, no unlimited |
| Admin access-pass builder | `apps/McomMallAdmin/app/admin/access-passes/new/page.tsx` | Plain number inputs, two toggles only, no unlimited |
| Dashboard usage hook | `apps/McomMall/service/system/hook.ts` | `useGetCapabilityUsage` exists but is not used anywhere |
| Voucher creation | `apps/mcom_mallAPI/src/resources/voucher/voucher.service.ts` | No capability check at all |
| Promotional imports | `apps/mcom_mallAPI/src/resources/promotion-offer/promotion-offers.service.ts` | No capability check |
| Public listings | Product, service, coupon, voucher, gift-card, loyalty, and promotion services | No concept of “locked by quota” |
| Downgrade behaviour | — | Nothing exists; old rows stay live forever |

---

## 3. Definitions and assumptions

- **Allowed**: the plan/pass toggle for the resource is on. If off, the resource cannot be created, edited, or published.
- **Limit**: `-1` means unlimited. Any `>= 0` value is a hard count.
- **Active row**: a row inside the limit. It is visible everywhere the plan allows.
- **Locked row**: a row outside the limit. It stays in the database, stays visible to its owner with a lock badge, and is hidden from all public/customer surfaces.
- **“Used”**: number of active rows, not total rows. This is what the dashboard meter shows.
- **“Locked”**: number of over-limit rows. Shown separately.
- **Which rows stay active**: newest first. For 10 products downgraded to 4, the newest 4 stay active and the 6 oldest become locked. This matches “the first 6 faded, the last 4 active”.
- **No destructive changes**: downgrades never archive, delete, unpublish, or mutate business data. Locking is reversible.
- **Already-issued instruments are safe**: locking a voucher product, gift-card template, coupon campaign, or loyalty programme stops new discovery/issuance. Vouchers and gift cards already sold remain redeemable, and orders already placed remain visible.
- **Coupon scope decision**: `maxCouponTemplates` should cover both `Coupon` campaigns and `CouponProduct` rows so the “Coupons” meter matches the whole coupon section. If the product owner prefers separate pools, add `maxCouponProducts` later; this plan assumes one combined pool.

---

## 4. Proposed configuration model

Extend `CapabilityQuotas` with the following keys. Existing keys stay unchanged.

```ts
export interface CapabilityQuotas {
  // Toggles
  allowProductListing: boolean;            // existing
  allowServiceListing: boolean;            // existing
  allowCouponCreation: boolean;            // new
  allowVoucherCreation: boolean;           // new
  allowGiftCardCreation: boolean;          // new
  allowLoyaltyPrograms: boolean;           // new
  allowPromotionalProductImports: boolean; // new
  allowPromotionalServiceImports: boolean; // new

  // Limits (-1 = unlimited)
  maxProducts: number;                     // existing
  maxServices: number;                     // existing
  maxCouponTemplates: number;              // existing
  maxVoucherTemplates: number;             // new
  maxGiftCardTemplates: number;            // existing
  maxLoyaltyPrograms: number;              // existing
  maxPromotionalProductImports: number;    // new
  maxPromotionalServiceImports: number;    // new
  maxImagesPerListing: number;             // existing
  featuredListingAllowance: number;        // existing
}
```

Example stored JSON:

```json
{
  "quotas": {
    "allowProductListing": true,
    "allowServiceListing": true,
    "allowCouponCreation": true,
    "allowVoucherCreation": true,
    "allowGiftCardCreation": true,
    "allowLoyaltyPrograms": false,
    "allowPromotionalProductImports": true,
    "allowPromotionalServiceImports": true,
    "maxProducts": 10,
    "maxServices": 10,
    "maxCouponTemplates": 4,
    "maxVoucherTemplates": -1,
    "maxGiftCardTemplates": 2,
    "maxLoyaltyPrograms": 0,
    "maxPromotionalProductImports": 5,
    "maxPromotionalServiceImports": 3,
    "maxImagesPerListing": 3,
    "featuredListingAllowance": 1
  }
}
```

### Backward compatibility / defaulting

Existing plan variants and access-pass snapshots do not have the new keys. Add one canonical normalizer in the API:

- Existing keys: merge current defaults as today.
- New toggles for coupons/gift cards/loyalty: infer from the old quota:
  - `max === -1 || max > 0` → `true`
  - `max === 0` → `false`
- New resources that never existed (vouchers, promotional imports): default to
  `allowed: false`, `limit: 0` so nobody receives a new capability retroactively.
- Always coerce missing numeric values to `0`.
- Apply the normalizer:
  - when resolving effective capability (`CapabilityService.getEffectiveConfigWithSource`)
  - when returning access-pass admin plans
  - when resolving access-pass grants
  - when merging membership variant config

Also run a one-off data backfill (section 8) to keep admin screens and reports readable without relying on the normalizer forever.

---

## 5. Backend implementation

### 5.1 Canonical schema and types

Update:

- `apps/mcom_mallAPI/src/common/capability/capability-schema.ts`
- `apps/mcom_mallAPI/src/resources/capability/interfaces/capability-config.interface.ts`
- `apps/mcom_mallAPI/src/resources/plans/entities/plan-variant.entity.ts`
- `apps/mcom_mallAPI/src/resources/plans/dto/create-plan.dto.ts`
- `apps/mcom_mallAPI/src/resources/access-passes/dto/access-pass-configuration.dto.ts`
- `apps/McomMallAdmin/service/access-passes/types.ts`
- `apps/McomMallAdmin/app/admin/types/plan.ts`
- `apps/McomMall/service/plans/types.ts`
- `apps/McomMall/service/access-passes/types.ts`
- `apps/McomMall/service/tiers/types.ts`

For plan DTOs, change every numeric quota from `@Min(0)` to `@Min(-1)` so unlimited is accepted. Keep access-pass DTOs as `@Min(-1)`.

Add the new keys to the schema descriptions so `/access-passes/schema` and `/system/plans/schema` expose them.

### 5.2 Configuration defaults in one place

Create `DEFAULT_CAPABILITY_CONFIGURATION` in the API (near the schema) and use it in:

- plan seeds (`apps/mcom_mallAPI/src/database/seeds/plans.seed.ts`)
- access-pass seeds (`apps/mcom_mallAPI/src/database/seeds/access-pass-plans.seed.ts`)
- `normalizeAccessPassConfiguration`
- `CapabilityService`
- admin plan defaults (`plan-schema.ts`)
- admin access-pass defaults (`service/access-passes/types.ts`)

Avoid five different default objects drifting apart.

### 5.3 Quota usage contract

Extend `GET /capability/usage` (`apps/mcom_mallAPI/src/resources/capability/capability.controller.ts`) to return a complete resource map. Keep the old `quotas` object temporarily for compatibility, but add:

```ts
{
  hasAccess: boolean;
  source: 'membership' | 'access_pass' | 'none';
  planName: string | null;
  expiresAt: string | null;
  daysRemaining: number | null;
  disabledNavIds: string[];
  resources: {
    products: QuotaUsage;
    services: QuotaUsage;
    coupons: QuotaUsage;
    vouchers: QuotaUsage;
    giftCards: QuotaUsage;
    loyaltyPrograms: QuotaUsage;
    promotionalProductImports: QuotaUsage;
    promotionalServiceImports: QuotaUsage;
    featuredListings: QuotaUsage;
    imagesPerListing: { limit: number; unlimited: boolean };
  };
  features: CapabilityFeatureFlags;
}

interface QuotaUsage {
  allowed: boolean;
  used: number;      // active rows
  locked: number;    // over-quota rows
  total: number;     // used + locked
  limit: number;     // -1 for unlimited
  remaining: number; // -1 when unlimited
  unlimited: boolean;
  canCreate: boolean;
}
```

When there is no active entitlement (`hasAccess: false`), return `allowed: false`, `used: 0`, `locked: total`, `canCreate: false` for every resource.

### 5.4 New capability actions and checks

Extend `ActionType` in `capability.service.ts`:

- `CREATE_VOUCHER`
- `IMPORT_PROMOTIONAL_PRODUCT`
- `IMPORT_PROMOTIONAL_SERVICE`

Update existing actions:

- `CREATE_COUPON_TEMPLATE` must check `allowCouponCreation` before the count check.
- `CREATE_GIFT_CARD_TEMPLATE` must check `allowGiftCardCreation`.
- `CREATE_LOYALTY_PROGRAM` must check `allowLoyaltyPrograms`.
- `CREATE_PRODUCT` / `CREATE_SERVICE` keep their toggles.
- All limit checks use **active row count**, not total row count, because locked rows must not permanently block recovery.

Error messages must be explicit because the dashboard shows them:

- `"Your current plan does not include coupons. Upgrade to create coupons."`
- `"You have reached your limit of 4 coupons. Delete or archive one, or upgrade your plan."`

### 5.5 Quota lock table

Add one generic table instead of adding boolean columns to every entity:

`resource_quota_locks`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | primary key |
| `userId` | uuid | indexed |
| `resourceType` | varchar | e.g. `product`, `service`, `coupon`, `coupon_product`, `voucher_product`, `gift_card_template`, `loyalty_offer`, `promotional_product_import`, `promotional_service_import` |
| `resourceId` | uuid | indexed |
| `reason` | varchar | `over_limit` or `not_allowed` |
| `lockedAt` | timestamptz | set on lock |
| `created_at` / `updated_at` | timestamptz | standard |

Indexes:

- unique `(resourceType, resourceId)`
- `(userId, resourceType)`
- public query helper relies on the unique `(resourceType, resourceId)` index.

Create `apps/mcom_mallAPI/src/database/migrations/<timestamp>-AddResourceQuotaLocks.ts`.

Why a table rather than `quotaLocked` columns:

- One migration instead of eight entity migrations.
- Public queries can use a uniform `NOT EXISTS`.
- Locking logic is centralized.
- Easy to add future resources.

### 5.6 Quota resource registry and `QuotaResourceService`

Create `apps/mcom_mallAPI/src/resources/capability/quota-resource.service.ts` (or `common/quota`).

It owns:

- A resource registry mapping resource key → repository/query + ranking column + owner path.
- Usage computation.
- Lock recomputation.
- Owner-row annotation.

Pseudo-code:

```ts
for (const resource of resources) {
  const rows = await resource.findRowsForOwner(userId); // newest first
  const allowed = config.quotas[resource.allowKey];
  const limit = config.quotas[resource.limitKey];

  let active: Row[];
  let locked: Row[];

  if (!allowed) {
    active = [];
    locked = rows;
  } else if (limit === -1) {
    active = rows;
    locked = [];
  } else {
    active = rows.slice(0, limit);
    locked = rows.slice(limit);
  }

  await this.replaceLocks(userId, resource.resourceType, locked, reason);
  usage[resource.key] = {
    allowed,
    used: active.length,
    locked: locked.length,
    total: rows.length,
    limit,
    remaining: limit === -1 ? -1 : Math.max(0, limit - active.length),
    unlimited: limit === -1,
    canCreate: allowed && (limit === -1 || active.length < limit),
  };
}
```

Ranking rules:

| Resource | Repository | Order | Quota |
|---|---|---|---|
| Products | `Product` via `business.user.id` | `created_at DESC` | `maxProducts` |
| Services | `Service` via owner | `created_at DESC` | `maxServices` |
| Coupons | `Coupon` + `CouponProduct` combined | `created_at DESC` | `maxCouponTemplates` |
| Vouchers | `VoucherProduct` via `user.id` | `createdAt DESC` | `maxVoucherTemplates` |
| Gift cards | `GiftCardTemplate` via `owner.id` | `created_at DESC` | `maxGiftCardTemplates` |
| Loyalty | `Offer` via `user.id` | `created_at DESC` | `maxLoyaltyPrograms` |
| Promo products | `BusinessPromotionOffer` joined to offer `offeringType = 'product'` and `isActive = true` | `importedAt DESC` | `maxPromotionalProductImports` |
| Promo services | same, `offeringType = 'service'` | `importedAt DESC` | `maxPromotionalServiceImports` |

Featured listings and images are special cases:

- **Featured**: do not lock/hide the listing. Compute `used` from featured products + services; if over the new allowance, public queries stop treating the overflow rows as featured (sort/badge only), and the dashboard shows “featured slot locked”. This avoids hiding a whole product because of a sort flag.
- **Images per listing**: `-1` unlimited. Enforce at create/update. On downgrade, public responses trim the gallery to the first `N` images and the dashboard shows a warning to remove extras. Do not lock the whole listing.

### 5.7 Recompute triggers

Add a small listener/service that calls `quotaResourceService.recomputeForUser(userId)` after:

- membership purchase verification / plan change
- trial start or conversion
- membership renewal success/cancel/expiry
- central membership grant sync
- access-pass grant, revoke, expiry, central sync
- access-pass refund/revoke
- admin plan variant configuration update (iterate users on that variant)
- admin access-pass config update (only future grants; existing snapshots stay stable)
- resource deletion, archive, or unpublish (so the oldest locked row can be promoted)
- a scheduled daily reconcile job as a safety net

Prefer `EventEmitter2` events for cross-module triggers:

- `MEMBERSHIP_ENTITLEMENT_CHANGED`
- `ACCESS_PASS_ENTITLEMENT_CHANGED`
- `PLAN_VARIANT_CONFIG_CHANGED`
- `OWNED_RESOURCE_REMOVED`

Keep recompute idempotent. Use a transaction when replacing lock rows. Protect against concurrent creation for the same user with a per-user advisory lock or serializable transaction in the create path.

Where to hook directly:

- `membership.service.ts` after `membershipRepo.save(...)` and after trial join.
- `membership-renewal.service.ts` when `membership.isActive = false` or renewal succeeds.
- `access-pass-grants.service.ts` after granting/revoking.
- `access-pass-expiry.service.ts` after expiry.
- `plans.service.ts` `updateVariant` after save.
- Product/service/coupon/voucher/gift-card/loyalty/promo delete methods.

### 5.8 Write-path enforcement

| Resource | File | Change |
|---|---|---|
| Products | `product.service.ts` | Count active only; keep toggle check |
| Services | `services.service.ts` | Count active only |
| Coupons | `coupon.service.ts` | Check `allowCouponCreation`; count active coupons + coupon products |
| Coupon products | `coupon-product.service.ts` | Same toggle and combined count |
| Vouchers | `voucher.service.ts` `createVoucherProduct` | Inject capability service, add `CREATE_VOUCHER` check + count `VoucherProduct` |
| Gift cards | `gift-card.service.ts` `createTemplate` | Check toggle + active count |
| Loyalty | `offer.service.ts` `create` | Check toggle + active count |
| Promo products | `promotion-offers.service.ts` `importOffer` | Resolve `offer.offeringType`; check matching toggle + active import count |
| Promo services | same | same |
| Images | `product.service.ts` / `services.service.ts` | Keep `assertListingImageLimit`, support `-1` on plans |
| Featured | `product.service.ts` / `services.service.ts` | Keep `assertFeaturedListingAllowed` |

Promotional offer detail pages and public promotion lists must also stop returning locked imports (see 5.9).

### 5.9 Public read filtering

Add a reusable helper:

```ts
quotaLockService.excludeLocked(qb, 'product', 'product'); // resourceType, alias
```

which adds:

```sql
AND NOT EXISTS (
  SELECT 1 FROM resource_quota_locks lock
  WHERE lock."resourceType" = :resourceType
    AND lock."resourceId" = product.id
)
```

Apply it to every public/customer query:

**Products**
- `product.service.ts`: `findAllPublic`, `findPublicBrands`, `findOneForViewer` (non-owner branch)
- `marketplace.service.ts`: `findPublicProducts`, marketplace sections
- `listings/listing.service.ts`
- `search/search.service.ts`
- `cart/cart.service.ts` (reject locked item when adding/validating)
- `order/order.service.ts` (reject checkout of locked item)
- `flash-sales/flash-sales.service.ts`, `rewards-integration/partner-catalog.service.ts` where products are surfaced

**Services**
- `services.service.ts`: `findAllPublic`, `search`, `findOneForViewer` (non-owner)
- `marketplace.service.ts`: `findPublicServices`
- `listings/listing.service.ts`
- booking creation: reject locked service

**Coupons**
- `coupon.service.ts`: public list/detail and any lookup used by checkout
- `coupon-product.service.ts`: `findAllPublic`, `findPublicById`
- coupon validation: decide whether already-saved coupons continue to work. Recommended: keep redemption working for coupons already saved/issued, but hide the campaign from discovery. If the business wants hard revocation, add an explicit “invalidate” action rather than doing it silently on downgrade.

**Vouchers**
- `voucher.service.ts`: `findAllPublicVoucherProducts`, `findActiveVoucherProductsByBusiness`
- purchase initiation: reject locked `VoucherProduct`
- already-issued vouchers continue to redeem

**Gift cards**
- `gift-card.service.ts`: `getPublicTemplates`, `findAllPublicTemplates`
- `purchaseGiftCard`: reject locked template
- already-issued gift cards continue to redeem

**Loyalty**
- `offer.service.ts`: `findActiveForBusiness`
- `offer-public.controller.ts` routes
- existing points/memberships remain valid

**Promotional imports**
- `promotion-offers.service.ts`: `getBusinessCatalogue` returns locked imports with `quotaLocked: true` for the owner, but `getPublicOffers` excludes them
- public business storefront queries

**Marketplace cache**
`marketplace.service.ts` has a 60-second in-memory cache. Recompute does not need to purge it immediately if 60 seconds is acceptable, but for correctness add a version counter or clear the cache when locks change for a user. At minimum document the 60-second window in the rollout notes.

### 5.10 Owner read annotations

Owner-facing list endpoints must return `quotaLocked: boolean` per row so the dashboard can fade items. Add one of:

- a `quotaLocked` property on each response DTO, or
- a small `decorateOwnerRows(resourceType, rows, lockedIds)` helper in each service.

Recommended helper in `QuotaResourceService`:

```ts
async annotate<T extends { id: string }>(
  userId: string,
  resourceType: string,
  rows: T[],
): Promise<Array<T & { quotaLocked: boolean; quotaLockReason: string | null }>>
```

Use `groupBy`/`IN` queries so a list page does not issue one lock query per row.

Apply to:

- products owner list/detail
- services owner list/detail
- coupons and coupon products
- voucher products
- gift card templates
- loyalty offers
- promotional catalogue (`imported` rows)
- featured state on product/service cards

When a resource is locked, **edit, publish, feature, and duplicate actions must be rejected by the API** even if the UI is bypassed. Deleting is allowed so the owner can recover; after deletion, recompute promotes the next locked row.

---

## 6. Admin UI changes

### 6.1 Shared quota control component

Create one component used by both the plan wizard and the access-pass builder, e.g.
`apps/McomMallAdmin/app/admin/components/QuotaControl.tsx`.

Each resource block shows:

```
┌──────────────────────────────────────────────┐
│ Products                            [Switch] │
│ Allow this business to create products       │
│                                              │
│ [ 5 ]  [x] Unlimited                         │
└──────────────────────────────────────────────┘
```

Behaviour:

- Toggle off → count and unlimited disabled, value retained in form state.
- Toggle on → count editable.
- Unlimited checked → count input disabled, value stored as `-1`.
- Unchecking unlimited → restore the last finite value (or `0`).

Use this for:

- Products
- Services
- Coupons
- Vouchers
- Gift cards
- Loyalty programmes
- Promotional product imports
- Promotional service imports
- Images per listing (no toggle)
- Featured listings (no toggle)

### 6.2 Plan builder

Files:

- `apps/McomMallAdmin/app/admin/plans/components/VariantColumn.tsx`
- `apps/McomMallAdmin/app/admin/plans/components/plan-schema.ts`
- `apps/McomMallAdmin/app/admin/types/plan.ts`
- `apps/McomMallAdmin/app/admin/plans/page.tsx`
- `apps/McomMallAdmin/app/pricing/components/PricingPageClient.tsx`

Changes:

- Replace the current quota grid and the two bottom switches with `QuotaControl` blocks.
- Change zod numeric validation from `.min(0)` to `.min(-1)`.
- Add all new fields to `DEFAULT_CONFIGURATION`.
- In `planToFormValues`, merge defaults for old plans.
- In plan list cards, display new resources with correct `Off` / `Unlimited` / numeric values.
- Update the public pricing preview labels.

### 6.3 Access-pass builder

Files:

- `apps/McomMallAdmin/app/admin/access-passes/new/page.tsx`
- `apps/McomMallAdmin/app/admin/access-passes/page.tsx`
- `apps/McomMallAdmin/service/access-passes/types.ts`

Changes:

- Replace `QUOTA_FIELDS` and the two switches with the same `QuotaControl` blocks.
- Update `DEFAULT_ACCESS_PASS_CONFIGURATION`.
- Update the summary chips (`Products`, `Services`, and new headline resources).
- Update access-pass list cards.
- If an edit screen is added later, reuse the same component and normalizer.

### 6.4 Admin summaries and validation

- Reject nonsensical values: `-1` or `>= 0` only; no decimals; no values below `-1`.
- If a toggle is off, force/display the effective limit as `0` but preserve the last value for when it is turned back on.
- Show a warning when an existing plan is edited below current usage: “12 businesses currently exceed this limit. Their oldest items will be locked, not deleted.” This can be a later enhancement; the backend already handles it.

---

## 7. Business dashboard UI

### 7.1 Capability context

Create a dashboard-level provider, e.g.
`apps/McomMall/components/capability/CapabilityProvider.tsx`.

- Wraps `apps/McomMall/app/dashboard/layout.tsx`.
- Calls `useGetCapabilityUsage`.
- Exposes `useCapability(resourceKey)` and `useCapabilityUsage()`.
- Refetches on window focus and after mutations.
- Invalidate the usage query after any create/delete/plan change.
- Handles `hasAccess: false` as “no active plan”.

### 7.2 Shared UI pieces

Create:

- `UsageMeter` — “2 of 4 coupons used” + progress bar; handles `Unlimited`.
- `CapabilityLockedNotice` — full-page or inline prompt with plan name, reason, and CTA to `/dashboard/subscription` and `/dashboard/access-passes`.
- `QuotaLockedBadge` — small “Locked by plan” badge for faded cards.
- `RequireCapability` — route wrapper for create/edit pages.

Rules:

- `allowed === false` → fade the whole resource, block create/edit/publish/feature. Show prompt.
- `allowed === true` and `canCreate === false` → page remains usable for existing items, but “Create” is disabled and opens the upgrade prompt.
- `quotaLocked === true` on an item → `opacity-50`, lock badge, edit/publish/feature disabled; delete allowed.

### 7.3 Navigation

Files:

- `apps/McomMall/lib/menu-items.ts`
- `apps/McomMall/app/dashboard/component/MenuContent.tsx`
- any other dashboard menu renderer that lists the same items

Changes:

- Add an optional `capability?: ResourceKey` to `MenuItem`.
- Map:

| Menu item | Resource |
|---|---|
| Product / Add Product | `products` |
| Service / Add Service | `services` |
| Coupons | `coupons` |
| Voucher | `vouchers` |
| Gift Card | `giftCards` |
| Loyalty & Reward | `loyaltyPrograms` |
| Promotions & Partnerships → MCOM Promotions | `promotionalProductImports` + `promotionalServiceImports` (fade only if both off) |

- When the capability is off, render the item at reduced opacity with a lock icon.
- Clicking still navigates to the page, where `RequireCapability` shows the prompt. This matches the requested “if clicked they can’t do anything but see a prompt”.
- Do not hide the item; fading keeps discoverability and upsell.

### 7.4 Page-by-page checklist

| Page | Work |
|---|---|
| `app/dashboard/store/products/page.tsx` and product cards | Usage meter, faded locked cards, disabled create, lock badge |
| `app/dashboard/store/products/add-product/page.tsx` | Wrap with `RequireCapability('products')`; show remaining image quota |
| `app/dashboard/store/products/edit/[id]/page.tsx` | Block editing locked products; allow delete |
| `app/dashboard/services/page.tsx`, `add-service`, `edit/[id]` | Same for services |
| `app/dashboard/coupons/page.tsx`, `coupons/new` | Meter “x of y coupons used”; lock banner; create prompt |
| `app/dashboard/coupons/products/*` | Same pool; annotate locked coupon products |
| `app/dashboard/vouchers/page.tsx`, `vouchers/new` | Meter; disable create; lock items |
| `app/dashboard/gift-card/templates/page.tsx`, `templates/new` | Meter; disable create; lock templates |
| `app/dashboard/loyalty/*` | Meter for loyalty programmes; lock offers; keep points/members visible |
| `app/dashboard/promotions/page.tsx` → `PromotionalCatalogPanel` | Show “x of y promotional products imported”; disable import buttons at limit; lock overflow imports |
| Product/service edit forms | Disable feature toggle when featured allowance is 0 or used up; show image limit |
| `app/dashboard/subscription/page.tsx` | Show used/remaining for every resource, not just raw limits |
| Dashboard summary/home cards | Optional: show top-level usage warnings |
| `app/dashboard/my-business` public preview | Show lock badges on preview items so the owner understands what is hidden publicly |

### 7.5 Direct URL access

`RequireCapability` handles:

- `/dashboard/coupons/new`
- `/dashboard/vouchers/new`
- `/dashboard/gift-card/templates/new`
- `/dashboard/store/products/add-product`
- `/dashboard/services/add-service`
- loyalty creation routes

If the API returns `403`, show the prompt rather than a generic error toast.

---

## 8. Data migration and backfill

1. Add `resource_quota_locks` table.
2. Add a one-off backfill script to merge new default keys into:
   - `plan_variants.configuration`
   - `access_pass_plans.configuration`
   - `access_pass_grants.configuration`
3. Deploy the normalizer first so reads are safe even before the backfill runs.
4. After deploy, run `recomputeAllUsers()` for users with an active membership, central grant, or access pass. Batch it (e.g. 200 users at a time) to avoid a long transaction.
5. Leave expired users to the daily reconcile job.

No existing rows are deleted or modified for locking. The only data writes are the new lock table and the jsonb default backfill.

---

## 9. Testing

### Unit

- Normalization: old config + new keys, missing toggles inferred correctly, `-1` preserved.
- `QuotaUsage` math: used/locked/remaining/canCreate for `0`, `3`, `-1`.
- Lock ordering: newest N active, oldest locked.
- Toggle off: all rows locked, used `0`.
- Toggle on: locks cleared.
- Create when `used === limit` fails; create when `used < limit` succeeds.
- Delete an active row promotes a locked row.
- Promotional imports respect `offeringType` and `isActive`.
- Featured allowance overflow does not hide listings.
- Images `-1` unlimited and finite trimming.

### API integration

- Admin creates a plan with all new fields; API accepts and returns them.
- Admin creates an access pass with unlimited values; snapshot contains them.
- Business on plan can create up to the limit; next create returns the specific 403 message.
- Downgrade from 10 to 4: owner list returns 4 active + 6 `quotaLocked`; public list returns only 4.
- Upgrade back: all rows become active again.
- Toggle a resource off: dashboard usage shows `allowed: false`; public endpoints hide all of that resource.
- Direct API bypass of edit/publish on a locked row returns 403.
- Already-issued voucher/gift card/coupon still validates after downgrade.
- Locked product in cart/checkout is rejected.

### Frontend

- Nav item fades, click still routes, prompt appears.
- Create button disabled at limit and opens prompt.
- “2 of 4 used” meter matches backend.
- Locked cards fade and show badge.
- Delete recovers a slot.
- Direct URL to a creation page shows the prompt.
- Unlimited renders as “Unlimited”, not `-1`.

### Regression

- Existing plans without new keys still load.
- Existing access-pass grants still resolve.
- Existing purchases/history still visible.
- No public page leaks a locked item.

---

## 10. Rollout order

1. **Config model + admin UI** — ship new fields, defaults, unlimited checkboxes, schema/DTO changes. Enforcement still uses old behaviour.
2. **Backend usage + lock service** — add table, normalizer, usage contract, recompute triggers, write-path checks.
3. **Dashboard UI** — context, meters, nav fading, prompts, faded items.
4. **Public hiding** — apply lock filters to products, services, coupons, vouchers, gift cards, loyalty, promotions, cart/checkout/search/marketplace.
5. **Backfill + recompute all active users**.
6. **Enable scheduled reconciliation and monitoring**.

This order lets each layer be tested before public listings start disappearing.

---

## 11. Acceptance criteria

- Admin can toggle and set a limit (or unlimited) for every listed resource on both plans and access passes.
- A business sees “x of y used” for each allowed resource.
- A disabled resource is faded in nav and shows an upgrade prompt on click/direct URL.
- Downgrading never deletes data: newest N stay active, older items are faded and read-only for the owner.
- Locked items are absent from marketplace, public storefront, search, public detail pages, cart, and checkout.
- Upgrading restores locked items automatically.
- Deleting an active item promotes the oldest locked item.
- Existing vouchers, gift cards, coupons, orders, and history remain usable/visible.
- `-1` is consistently shown and handled as “Unlimited”.
- No old plan or access-pass snapshot breaks because of missing keys.

---

## 12. Open product decisions

1. **Coupon pool scope** — should `Coupon` campaigns and `CouponProduct` rows share one quota, or get separate limits? This plan assumes one combined “Coupons” pool.
2. **Already-saved coupons** — should customers keep redeeming coupons they saved before a downgrade? This plan recommends yes; hide only new discovery.
3. **Featured overflow** — should overflow featured listings lose their public “featured” badge/sort only (recommended), or be hidden entirely? Hiding a paid product because of a sort flag is not recommended.
4. **Image overflow** — trim the public gallery to the new limit, or show the whole gallery with a dashboard warning? This plan recommends trimming plus a warning.
5. **Legacy defaults** — new vouchers/promotional-import capabilities default to off for existing plans; admins must explicitly enable them. If the product wants them on by default, change the normalizer defaults before rollout.
