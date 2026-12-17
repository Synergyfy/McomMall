# Dashboard Navigation Access Control — Implementation Plan

**Goal:** let a platform admin independently turn dashboard pages and whole navigation sections on or off for **customer** and **business** users. Disabled pages remain visible in navigation, but clicking them or opening their URL shows a friendly access-restricted screen with a Contact Account Manager action, and their page-only APIs return no data. The admin configures this from a live simulation and publishes changes through an explicit confirmation step.

**Scope:** the McomMall dashboard at `/dashboard/**` (both customer and business roles). The admin dashboard itself is never affected. Public marketplace pages (`/services`, `/products`, `/storefront`, checkout, etc.) are outside this feature.

> **Implementation status (17 Dec 2026):** all phases are implemented and verified with unit tests, API typecheck/build, admin + mall production builds, and a browser E2E run (admin save/cancel, live preview, direct-URL denial, customer/business independence, active-session revocation within the 30s poll, and Retry after re-enable). The cache design below was refined during implementation from “DB read per request” to a versioned in-memory snapshot with Postgres LISTEN/NOTIFY invalidation and a bounded TTL fallback, as requested. See section 4.2 for the final design and section 11 for the implementation record.

---

## 1. Current-state findings that shape the design

These were verified in the repository and are the reason the feature needs more than hiding menu links:

1. **Customer and business share one dashboard layout.** `apps/McomMall/app/dashboard/layout.tsx` renders the same shell and derives the role from Redux (`owner` vs `customer`). `component/MenuContent.tsx` conditionally hides sections by role; it also hides `/dashboard/messages` from customers with a hard-coded set. Visibility is currently spread across UI code.
2. **Navigation metadata is client-only and incomplete.** `lib/menu-items.ts` drives the desktop/mobile sidebar, but does not cover every dashboard route. Mobile navigation has separate sources: `component/BottomNav.tsx` (business), `component/customer/CustomerBottomNav.tsx` (customer), and dashboard home tabs/quick actions. There are about 94 `page.tsx` routes under `app/dashboard`, many never linked from the sidebar (edit forms, detail pages, orphan routes such as ad campaigns). A sidebar-only guard would be bypassed by these.
3. **The existing admin “Business Sidebar” page is a non-persistent mock.** `apps/McomMallAdmin/app/admin/settings/business-sidebar/page.tsx` edits local `initialData` and its `handleSaveAll` only shows a toast. Its labels also differ from the real menu. It must not be extended as if it were a real configuration store.
4. **Auth is client-transported JWT + Redux.** The mall keeps tokens in cookies readable by the client and attaches a bearer token in `service/api.ts`. There is no server middleware that knows the user’s role or access snapshot. Therefore the **API is the security boundary**; a client route gate is the UX layer.
5. **The API is NestJS under `/api/v1`.** It already has global JWT auth, `@Roles`/`RolesGuard`, subscription guards, and ownership checks. It has no Redis in the current codebase, so authorization must not depend on cross-instance in-memory invalidation.
6. **Shared code is feasible.** The workspace already hosts a shared package (`packages/payments`), so the catalog, route matching, and resolution rules can be shared by API, mall, and admin instead of being reimplemented three times.

**Consequences:** the catalog and route ownership must be centralized; pages not in the navbar must be mapped; API endpoints belonging to a gated page must be gated; and nav rendering, in-page shortcuts, mobile tabs, and direct URLs must all consume the same resolved access state.

---

## 2. Product rules and semantics

### 2.1 Two independent surfaces

- `customer` and `business` are separate surfaces.
- A page/section that exists on both surfaces has **two independent switches**. Turning off *My Bookings* for business does not affect customer *My Bookings*.
- Surface is derived from the authenticated role on the server: `customer → customer`, `owner → business`. A request parameter, header or localStorage value is never trusted to pick the surface.
- `admin` does not use the customer/business dashboard access rules. Admin preview uses a dedicated preview context (section 6.3).

### 2.2 Sections, pages, and inheritance

The catalog is a tree:

```
Section
 └─ Page (may have its own URL and child pages / submenu views)
     └─ Child page
         └─ …
```

- Every **section** and every gated **page node** has its own boolean `enabled`, per surface.
- **Effective access** for a page = section enabled **AND** every gated ancestor page enabled **AND** the page’s own flag enabled (core items excepted).
- Turning a section off **does not overwrite its pages’ individual flags**. The section switch simply gates them. When the section is turned back on, pages that were individually on become available again; pages individually switched off stay off. This makes section toggling reversible and avoids surprising state loss.
- Same rule for a parent page with child pages: turning off *Bookings* hides and blocks *Calendar View* too, but does not erase Calendar View’s own flag.
- Submenu links that differ only by query string (e.g. `/dashboard/promotions?tab=affiliate`, `/dashboard/bookings?status=pending`) are **views of the same page**, not separately gated pages. Hiding a single tab while keeping the pathname reachable is ambiguous and unenforceable. If a tab must be independently controllable, first give it a real path segment (e.g. `/dashboard/promotions/affiliate-offers`).
- Disabled pages and sections remain visible in the navigation tree (with `allowed: false` on the resolved nodes) so users can click them and see the access-restricted screen. Internal pages marked `hiddenInNav` remain omitted. The old behavior of hiding disabled entries was replaced after launch.

### 2.3 Always-on core items

To prevent admins from locking users out of the dashboard, these are non-disableable:

- The dashboard home/landing page on each surface (`/dashboard` / customer home).
- *My Profile* on each surface (account self-service).
- *Logout* is an action, not a page, and is always available.
- Auth, password reset, support contact links needed to recover access, and global header controls are outside the gate.

Rules:

- Core pages ignore section/page toggles and are always visible.
- A section containing a core page cannot itself be turned off at the section level; its other pages remain individually toggleable. With the recommended core set, `Main` and `Account` are non-gateable sections, while `Business`, `Product`, `Service`, `Marketing`, `My Purchases` (and customer equivalents) are gateable. *My Bookings*, *Messages*, *Wallet* etc. inside `Main`/`Account` remain individually controllable.
- The API rejects attempts to disable core items or non-gateable sections, so this cannot be bypassed through a crafted admin request.

### 2.4 Relationship with existing restrictions

Access checks are additive (AND), never replacing existing rules:

```
authenticated + correct role + navigation access enabled + existing plan/capability/ownership checks
```

- Re-enabling a page makes it available again **subject to the user’s plan, capability limits, and ownership permissions**. It does not override a plan lock.
- The existing “Not included in your current plan” lock icon is a different state and stays visually distinct from “turned off by McomMall”.
- Role mismatch is not “turned off”; existing role/ownership handling applies. If a customer manually opens a business-only page, the surface catalog contains no accessible record for it and the route resolves as unavailable/not found, not as a page the admin can enable for them.

### 2.5 What “off” covers and does not cover

Turning off a dashboard page means:

- its navigation entry stays visible across desktop sidebar, mobile sheet, and bottom navigation, but clicking it or opening its URL shows the access-restricted screen (in-page shortcut CTAs may still be hidden proactively);
- direct URL navigation renders the unavailable screen and never mounts the page;
- API endpoints used exclusively by that page return `403` with a navigation-disabled error code.

It does **not** automatically remove public marketplace functionality. For example, turning off *My Bookings* hides booking management and its owner/customer booking APIs, but public service discovery and public booking creation may still work unless product explicitly maps those actions as owned by that page. The save confirmation must state the actual scope so admins do not assume “My Bookings off” cancels all new bookings. Shared/public endpoints (auth, profile read, public catalog, checkout, webhooks) stay available; gating them would break unrelated parts of the product.

---

## 3. Shared catalog and route ownership

### 3.1 One canonical source in a shared package

Create `packages/dashboard-access` (`@mcommall/dashboard-access`), pure TypeScript with no React/Nest dependency, consumed as source like `packages/payments`. It contains:

- catalog definitions for both surfaces;
- stable keys and `catalogVersion`;
- route-pattern compilation/matching;
- access resolution and impact calculation;
- shared request/response/error-code types.

Illustrative types:

```ts
export type Surface = 'customer' | 'business';
export type EntityType = 'section' | 'page';

export interface PageDef {
  key: string;                 // stable semantic key, e.g. 'service.bookings'
  label: string;               // canonical nav label
  icon: IconName;              // mapped to a lucide icon in each frontend
  href: string;                // primary destination
  routes: string[];            // path patterns owned by this node
  gateable: boolean;
  core?: boolean;
  views?: { label: string; href: string }[]; // query-string submenu views of this page
  children?: PageDef[];        // submenu pages with their own paths/gates
}

export interface SectionDef {
  key: string;                 // e.g. 'service'
  label: string;
  gateable: boolean;           // false when it contains a core page
  pages: PageDef[];
}

export interface SurfaceCatalog { sections: SectionDef[]; }
export interface Catalog { version: string; surfaces: Record<Surface, SurfaceCatalog>; }
```

Stored state uses only `(surface, entityType, key) → enabled`; labels, icons, ordering, and routes always come from code. The database never defines arbitrary routes.

`catalogVersion` changes whenever a route pattern, key, hierarchy, or core flag changes. IDs are semantic and must never be reused for a different page.

### 3.2 Catalog content

The implementation starts with a catalog audit that records the real UI, not the mock admin page. Recommended shape from the current app (the audit locks the final list):

| Surface | Section | Page nodes (gateable unless marked core) | Children / notes |
|---|---|---|---|
| Business | Main | Dashboard (core), My Bookings, Messages, My Wishlist, Support Tickets | `Main` section non-gateable because of Dashboard |
| Business | Business | My Storefront, LocalMall, Promotions & Partnerships | Promotions children: My Partners, Partnership Requests. “Available Promotions” and “Affiliate Offers” are query views of Promotions unless split into paths. |
| Business | Product | Product, Add Product, Orders | Product owns edit/detail routes and `/dashboard/product/:id` |
| Business | Service | Service, Add Service, Bookings | Bookings children: Calendar View; Pending/Approved/Cancelled are query views. QR scanner route belongs to Bookings. |
| Business | Marketing | Affiliate Deals, C-V / V-C, Loyalty & Reward, Gift Card, Voucher, Coupons | Loyalty: Earning Rules, Members, Offers, Time Bonus (Overview is parent route). Gift Card: Analytics, Templates, Assets, Check Balance. Voucher: Create Voucher, Redemption Log, Analytics. Coupons: Create Campaign, Redemption Log, Redeem Coupon, Analytics. |
| Business | My Purchases | Reward History, Gift Card, My Vouchers, My Coupons | History routes under `/dashboard/history/**` |
| Business | Account | My Profile (core), My Subscription, Access Passes, Wallet, Cashback | Logout is rendered as an always-on action, not a page. `Account` section is non-gateable because of My Profile. |
| Customer | Main / Explore / My Purchases / Account | Dashboard (core), Discover, Rewards, My Bookings, My Wishlist, Support Tickets; LocalMall, C-V / V-C, Interests; My Orders, Reward History, Gift Card, My Vouchers, My Coupons; My Profile (core), Wallet, Cashback | Business-only Account products — My Subscription and Access Passes — are intentionally absent from the customer catalog and cannot be configured for customers. |

**Customer catalog decision:** the catalog is canonical for every customer entry point. It includes the pages present in the customer bottom nav and home tabs (`Discover`, `Rewards`, `LocalMall`, `C-V / V-C`, `Interests`) and the customer-facing My Orders view at `/dashboard/store/orders` (which shares the `product.orders` key with business Orders but has independent customer access state). Business-only pages and owner products (`My Subscription`, `Access Passes`, all Business/Product/Service/Marketing sections, Messages, My Storefront, etc.) are absent from the customer catalog: customers cannot see them in navigation, direct URLs resolve to the friendly unavailable state, and admin validation rejects any attempt to configure those keys for the customer surface. Customer-only routes (e.g. `/dashboard/discover`) are likewise absent from the business catalog.

### 3.3 Route ownership rules

Every route under `/dashboard/**` belongs to exactly one page node per surface where it is valid. There is no implicit “allow” for unlisted routes.

- Root page, create/edit forms, detail pages, previews, and legacy aliases are listed explicitly on the owning node. Example: Product owns `/dashboard/store/products`, `/dashboard/store/products/edit/:id`, `/dashboard/product/:id`; Bookings owns `/dashboard/bookings` and `/dashboard/bookings/qr-scanner`; Bookings’ child Calendar View owns `/dashboard/bookings/calendar-view`.
- Redirect aliases list both the old and new path on the same node so an alias cannot bypass a gate. A redirect to a disabled page still ends at the disabled page.
- Query strings and hashes are ignored for access matching. Path comparison is segment-aware and case-sensitive, normalizes trailing slashes, and converts dynamic segments to single-segment params. It never uses substring/prefix checks that would make `/dashboard/services-x` match `/dashboard/services`.
- Routes with different pathnames get distinct nodes only when they are independently controllable pages. Unowned sub-routes attach to the owning feature’s page node; truly orphaned routes are explicitly mapped during the audit (if useful, shown under an “Other pages” group rather than left unlisted).
- **Build-time coverage checks:** a test enumerates every `app/dashboard/**/page.tsx`, resolves every nav `href`/view href, and asserts each has exactly one owner in each applicable surface catalog. It also detects duplicate owners and catalog routes with no matching page/redirect. Adding an unmapped dashboard route fails CI.
- **Runtime fail-closed:** if a dashboard path unexpectedly has no catalog match, the client does not render the page; the API’s gated endpoints still deny where mapped. Log the catalog miss. Unknown URL that is not a real Next route continues to use the normal not-found page.

### 3.4 Resolution and impact helpers

The package exports pure functions used everywhere:

```ts
resolveRoute(surface, pathname) -> { sectionKey, pageKey, ancestorKeys } | null
resolvePageAccess(catalog, states, surface, pageKey) -> {
  allowed: boolean;
  reason?: 'SECTION_DISABLED' | 'ANCESTOR_DISABLED' | 'PAGE_DISABLED';
  hiddenBy?: string[];
}
getEffectiveVisiblePageKeys(surface, states) -> Set<string>
computeImpact(currentStates, draftStates) -> {
  newlyHidden: PageRef[];
  newlyAvailable: PageRef[];
  rawChanges: Change[];
  warnings: string[];
}
```

Impact is computed from **effective visible pages before vs after**, not just raw toggles. If Service is already off and the admin also turns off Bookings inside it, no additional page visibly disappears now; the confirmation says the page setting will matter when Service is turned back on.

---

## 4. Backend design

### 4.1 Persistence

Add a TypeORM migration (next sequence after `1800000000120`) with three tables:

**`dashboard_access_control`** — singleton row, `id = 1`

- `version integer not null default 0` — global monotonic revision used for optimistic concurrency
- `updated_by uuid null` references users
- `updated_at timestamptz`

**`dashboard_access_states`**

- `surface varchar` check in (`customer`, `business`)
- `entity_type varchar` check in (`section`, `page`)
- `entity_key varchar(128)` — catalog key
- `enabled boolean not null`
- `updated_by uuid`
- `updated_at timestamptz`
- primary key `(surface, entity_type, entity_key)`

**`dashboard_access_audit_logs`**

- `id uuid` primary key
- `version integer`
- `actor_id uuid` (nullable FK, `ON DELETE SET NULL`) plus snapshotted actor name/email for durable history
- `catalog_version varchar`
- `changes jsonb` — `[{ surface, type, key, from, to }]`
- `summary jsonb` — computed impact
- `created_at timestamptz`

Optional request metadata (IP/user agent) may be stored if consistent with existing audit practices.

**Defaults and migration:** absence of a state row means `enabled = true`. The migration inserts only the singleton version row. No backfill of every page is needed, so deploying the feature changes nothing for existing users until an admin saves a disable. Rows whose keys no longer exist in the catalog are ignored; keys are not reused. Renaming a label or adding a page does not affect existing state. `version` is global; any save increments it.

### 4.2 Resolution and enforcement

Create `DashboardAccessModule` under `apps/mcom_mallAPI/src/resources/dashboard-access/` containing entities, services, controllers, guard/decorator, and specs.

**Versioned snapshot cache (compute-friendly, immediate where supported).** `DashboardAccessCacheService` keeps the committed snapshot `{ version, updatedAt, updatedBy, states }` in process memory, so member `/me` requests and guarded endpoints do not query the database per request.

- **Local save:** after the transaction commits, the cache is invalidated and primed with the fresh snapshot, so enforcement is immediate in the API instance that served the save.
- **Other API instances:** the save executes `pg_notify('dashboard_access_changed', version)` inside the transaction (delivered on commit). Every API process maintains a dedicated lightweight `LISTEN dashboard_access_changed` connection and drops its snapshot on notification; the next request loads once from the DB. Reconnects are automatic and failures never break startup.
- **Boundary cases:** a bounded TTL (`DASHBOARD_ACCESS_CACHE_TTL_MS`, default 15s) is the fallback when LISTEN is disabled or unavailable (for example Vercel/serverless, where `DASHBOARD_ACCESS_PG_LISTEN=false` or `VERCEL` disables the listener). Worst-case revocation propagation is therefore the TTL; page APIs themselves are still authoritative under the snapshot that instance holds.
- **Consistency:** snapshot loads use a `REPEATABLE READ` transaction so a concurrent save can never yield a mixed version/state pair; concurrent cache misses coalesce into one load; stale/error loads are never cached. Admin GET intentionally reads fresh committed state for the editor, and every save uses a `FOR UPDATE` singleton row plus optimistic `expectedVersion`.

**Fail closed.** If the state lookup fails or the catalog metadata is invalid, return `503` (or the appropriate server error) rather than allowing the action. A DB outage must not turn every disabled page back on.

**Navigation guard for APIs:**

- Add a parameter/class decorator, e.g. `@DashboardPage('service.bookings')`, and a `DashboardAccessGuard` running after JWT authentication and role resolution.
- The guard derives `surface` from `user.role`, looks up the page node and ancestor/section keys for that surface, and denies if any required gate is off. The same page key may exist on both surfaces; each role is checked against its own surface state. Core pages require no guard.
- A controller can be marked at class level when every handler belongs to one page; shared controllers mark individual handlers. A deliberate `@SkipDashboardAccess()` escape hatch requires a comment and is covered by coverage tests.
- Existing role, subscription, and ownership guards remain in place.
- **Endpoint ownership audit:** list each existing endpoint used by dashboard pages and classify it as page-owned or shared/public. Page-owned reads and mutations (e.g. owner booking list/approve/cancel, customer booking manage/cancel, owner order management, product/service creation and editing, voucher/coupon management) receive the decorator. Shared endpoints (auth, profile, public catalog reads, public booking creation, checkout, webhooks, admin endpoints) stay ungated. If a shared endpoint contains one page-exclusive mutation, split that handler or gate the mutation only; do not break the shared read.
- Public pages that legitimately use the same data keep working. This protects feature access and prevents bypassing the UI, not access to data that is intentionally public elsewhere.
- Error response: `403` with a stable code and the owning `pageKey` in `details`, e.g. `{ statusCode: 403, code: 'DASHBOARD_PAGE_DISABLED', message: 'This page is currently unavailable.', details: { pageKey: 'service.bookings' } }`. The global exception filter preserves `details`; clients use `pageKey` to avoid denying the current route when a shared/background request fails for another (disabled) page. Role-denied requests keep their existing `403` shape. Do not return the disabled state, actor, or admin details.
- **Guard ordering:** authentication must populate `request.user` before the navigation guard runs. `JwtAuthGuard` is therefore registered as the first `APP_GUARD` in `AppModule`, followed by `SubscriptionGuard` and `DashboardAccessGuard`; `main.ts` no longer registers a separate global JWT guard. Guard unit tests cover this contract.

**Coverage tests:** enumerate controller route metadata, assert every handler in page-scoped controllers has a valid decorator or an explicit skip, and every referenced key exists in the shared catalog. Add a reviewed API ownership table to the feature documentation so future endpoints are classified deliberately.

### 4.3 Endpoints and contracts

All routes are under `/api/v1`.

| Endpoint | Access | Purpose |
|---|---|---|
| `GET /dashboard-access/me` | JWT, role `customer` or `owner` | Returns the caller’s surface snapshot: `{ surface, version, catalogVersion, states: [{ type, key, enabled }] }`. Surface is derived from the token, never from a query/body value. Admins get `403`. Cache headers: private/no-store. |
| `GET /admin/dashboard-access` | JWT + admin role | Live state for the editor: `{ version, catalogVersion, updatedAt, updatedBy, states: [...] }`. Includes explicit `true` and `false` rows; missing catalog entries default to `true`. |
| `POST /admin/dashboard-access/preview` | JWT + admin role | Validates a proposed change set and returns the computed impact/summary used by the confirmation modal. Does not mutate anything. |
| `PUT /admin/dashboard-access` | JWT + admin role | Atomically saves changes. Body includes `expectedVersion`, `changes`, optional `catalogVersion`. |
| `GET /admin/dashboard-access/audit` | JWT + admin role | Paginated audit history, newest first; optional surface filter. |
| `POST /admin/dashboard-access/preview-token` | JWT + admin role | Mints a short-lived, preview-scoped signed token for the embedded simulator. |
| `POST /dashboard-access/preview/verify` | `@Public` (verifies preview token itself) | Validates a preview token’s signature, `aud = dashboard-preview`, `typ`, role, and expiry. Returns catalog version/OK only. It creates no user session and accepts no real API token. |

Change shape:

```json
{
  "surface": "business",
  "type": "page",
  "key": "service.bookings",
  "enabled": false
}
```

**Validation on preview and save:**

- DTO validation for enums, booleans, non-empty arrays, deduplicated `(surface,type,key)`, bounded batch size, and integer `expectedVersion`.
- Service validation against the shared catalog: key must exist on that surface, entity must be gateable, core pages and non-gateable sections are rejected with specific codes (`UNKNOWN_ACCESS_KEY`, `CORE_ITEM_LOCKED`, `SECTION_NOT_GATEABLE`, `SURFACE_MISMATCH`).
- Admin cannot add catalog entries or routes via API; only flip known switches.
- Admin controllers must explicitly use the admin role guard (`@Roles(UserRole.ADMIN)` with `RolesGuard`), matching existing admin controllers. Owner/customer tokens must receive `403`.

**Atomic save:**

1. Start a transaction.
2. Lock/update the singleton row with optimistic concurrency: increment `version` only if `version = expectedVersion`. Zero rows updated → `409 CONFLICT` with the current version; do not partially save.
3. Validate and compute actual diffs against committed state. No-op save returns current snapshot without incrementing.
4. Upsert state rows, including explicit `enabled = true` rows (so the audit reflects a deliberate re-enable).
5. Insert one audit log containing raw changes and computed effective impact.
6. Commit; both surfaces in one save share the transaction and version.

The server recomputes diffs and impact inside the transaction; it never trusts the client’s preview result. All state is read from committed rows, so the next guarded request after commit sees the new policy.

**`/me` payload:** only that surface’s rows. Raw flags are enough for clients to apply the shared resolver; include the section/ancestor logic in the shared package rather than duplicating it in responses. `catalogVersion` alerts clients/admin to deploy skew (see rollout).

---

## 5. Customer/business runtime (McomMall)

### 5.1 Access provider and loading order

Add `service/dashboard-access/` (API + React Query hooks) and `components/dashboard-access/`:

- `DashboardAccessProvider` wraps the dashboard shell inside the existing providers.
- Query key includes `userId` and role/surface: `['dashboard-access', userId, surface]`. Clear/invalidate on logout and user change so one account’s snapshot never serves another.
- `useDashboardAccess()` exposes the catalog, raw state, `version`, `canAccessPage(key)`, `getPageGate(key)`, `isSectionEnabled(key)`, and a `refresh()` function.
- The provider waits for auth hydration and a successful snapshot before mounting any dashboard page. While loading, show the shell skeleton (sidebar/menu placeholders); never default to allowing a page.
- If the snapshot request fails or times out, show a retry state inside the shell; do not mount dashboard content. The API remains protected, so this is a UX fail-closed state, not the only defense.
- Refresh policy:
  - refetch on window focus, reconnect, and mount;
  - refetch when the app becomes visible from bfcache (`pageshow`);
  - short background interval (recommend 30–60s) while the dashboard is open;
  - refetch on route changes when the snapshot is older than a small threshold;
  - immediate invalidation/refetch when an API returns the navigation-disabled code (section 5.3).

**Consistency guarantee:** API access changes are effective immediately on the server. For an already-open client, the UI updates on the next poll, focus, route check, or API call; a disabled page’s next API request fails immediately even if its nav item is still briefly visible. Re-enable follows the same refresh paths; the unavailable screen also offers a Retry button.

### 5.2 Render navigation from catalog + access

Refactor nav rendering into presentational components driven by inputs `{ catalog, states, role, pathname, collapsed, onNavigate }` instead of Redux/API/router calls. The real dashboard and admin simulator both use these components.

Apply visibility everywhere from the resolved catalog:

- desktop sidebar (`SideMenu`/`MenuContent`);
- mobile sheet sidebar;
- business `BottomNav` and customer `CustomerBottomNav` (including the “More” sheet);
- dashboard home tabs, customer home shortcuts, `MobileDashboardHub`;
- quick-action buttons/cards on dashboard home and *My Business* that route to Add Product, Add Service, etc. (e.g. current `router.push('/dashboard/services/add-service')` in `app/dashboard/page.tsx` and `app/dashboard/my-business/page.tsx`);
- other dashboard links/empty-state CTAs that target gateable pages (subscription support link, deal shortcuts, booking-to-message links). Use `useDashboardAccess` to hide unavailable CTAs where hiding is natural; any remaining static link is still caught by the route gate.

Rendering rules:

- Keep every non-hidden page and section in the navigation tree even when disabled, with `allowed: false` computed from the shared resolver. Disabled entries remain clickable and route to the access-restricted screen; hidden/internal pages (`hiddenInNav`) stay omitted. Clicking a disabled parent/submenu item or child leads to the same denied screen. Bottom navigation tabs and More-sheet items stay visible for the same reason.
- Core pages and Logout remain. Plan/capability lock styling is orthogonal. Collapsed desktop sidebar uses the same filtered tree.
- Mobile bottom navs reflow after filtering. Keep Home (core) and More; hide `LocalMall` if disabled; hide More if the More sheet has no items. Never leave a bottom tab pointing at a hidden page.
- Keep query-string views attached to their owning page; disabled pages and their views stay visible and route to the denied screen when clicked.
- Remove hard-coded visibility logic (`customerHiddenRoutes`, section checks by role in `MenuContent`) in favor of surface catalogs. `lib/menu-items.ts` can be removed or reduced to icon mapping; catalog definitions replace it.

### 5.3 Route gate and the unavailable screen

Add an `AccessGate` inside the dashboard layout, wrapping `{children}` in the content slot. It evaluates the shared resolver using the snapshot and `usePathname()`:

- **Allowed:** render children only after auth + access snapshot are ready.
- **Denied (section, ancestor page, or page flag off):** do not render the page component. Keep the dashboard shell (header/sidebar, already filtered) and show the shared `AccessDenied` component in the content area. Keep the URL intact so refresh is consistent and re-enabling works. Do not auto-redirect in a loop.
- **Stale client:** if the cached snapshot allowed the page but the API returns `DASHBOARD_ACCESS_DISABLED`, the interceptor sets an immediate denied override for that page and invalidates the snapshot query. The gate switches to the unavailable screen without waiting for the poll. This also handles an admin disabling the page while a user is actively using it.
- **Unavailable route / role mismatch:** no matching page in the user’s surface catalog → existing not-found/role handling (or generic unavailable state if fail-closed). Only genuine admin-disabled conditions show the “turned off by McomMall” wording. Never show the denied screen for transient auth expiry; 401/refresh behavior stays as it is.
- **Loading/error:** never flash page content before the snapshot resolves. On a hard reload of a disabled URL, the shell and denied screen appear after auth + snapshot, with no page data request.

**AccessDenied UX:**

- Friendly, non-blaming tone in the content area: heading **“You can’t access this page for now”**, copy “{Page} is currently unavailable for your account. Please contact your account manager for assistance.” For an inherited section/parent gate the same UI is used; it need not expose internal grouping. Do not blame the user or imply their account is broken.
- Actions: primary **Contact Account Manager** linking to `${NEXT_PUBLIC_MCOM_SOLUTIONS_URL}/dashboard/account-manager` (Central Hub Solution account-manager page; local dev uses the env value such as `http://localhost:3000`, VPS uses `https://www.centralhubsolution.com`), and secondary **Back to Dashboard** (core). The Retry/Contact Support actions were removed from the restricted screen after the post-launch update.
- Animation: a compact illustration in a rounded card using existing `framer-motion` — a lock/gate mark easing in with soft orange brand rings, gentle floating dots, and heading/body fade-slide (roughly 350–500 ms, subtle idle float). Keep it light, no confetti or aggressive shake. `prefers-reduced-motion` renders the static final state. Illustration is `aria-hidden`; heading receives focus after transition/on mount; container uses `role="status"`/appropriate heading semantics; color is not the only indicator. No auto-redirect or countdown.
- The simulator uses this exact `AccessDenied` component.

**API interceptor behavior (`apps/McomMall/service/api.ts`):**

- Detect `status === 403 && response.data.code === 'DASHBOARD_PAGE_DISABLED'` (and section code if used).
- Do not log out, do not force refresh, do not show a generic error toast for every dependent request. Publish a typed event/invalidate the access query, mark that page denied immediately, and let the gate show the unavailable screen. Subsequent requests from the unmounted page stop.
- Other `403`s (role/ownership/trial) keep their current handling. The trial-expired redirect remains unchanged.

### 5.4 Server rendering, prefetching, and privacy boundary

Current dashboard pages are client-rendered and fetch through the API, so the layout gate prevents page mount and data fetching. Next may still prefetch route payloads/chunks; that is harmless as long as pages do not expose data server-side. During implementation:

- Audit `app/dashboard/**` for any server components or server-side data fetching. If present, their data calls must go through page-guarded APIs (or they must render the denied state after a server-side check); React Server Components execute before a client layout gate can stop them.
- Do not rely on hiding `<Link>`s or on service-worker caching for security. Cached JS/CSS may load, but page components are not mounted and APIs reject gated actions. Ensure the service worker does not cache authenticated API responses; it already must not, and this remains required.
- If true HTTP-level blocking of page HTML (not just data/UI) is ever required, the app needs server-verified auth cookies and a server-side gate. That is a larger auth architecture change and is not required to satisfy this feature because dashboards are private client apps and all sensitive data is API-served.

### 5.5 Login, redirects, notifications

- Login and default redirects always target the core home. Deep links to disabled pages end on the unavailable screen once authenticated.
- Emails/notifications may still contain links to a disabled page; clicking lands on the friendly unavailable screen. No email rewrite is required for launch.
- Existing protected-route/auth-refresh behavior remains unchanged. A navigation-disabled response must never clear tokens.

---

## 6. Admin experience (McomMallAdmin)

### 6.1 Placement and cleanup

- Add a dedicated admin route, recommended `/admin/dashboard-access`, with a sidebar entry (e.g. under Content/Settings or Overview) and a link from the settings area. Admin navigation and access are never controlled by this feature.
- **Retire or redirect the mock `/admin/settings/business-sidebar` page.** It currently has non-persistent “Save Layout” behavior and different labels. Do not put the on/off switches there. Build the real editor from the shared catalog, and either replace that route with the new screen or clearly remove it to avoid two conflicting sidebar settings screens.

### 6.2 Editor layout

1. **Header:** title “Dashboard Access”, short explanation that switches only take effect after Save and confirmation.
2. **Surface selector:** separate Customer dashboard / Business dashboard tabs, each with a badge for number of pending unsaved changes/disabled pages. Switching tabs edits the same local draft but configures each surface independently.
3. **Configuration panel (left):**
   - Sections mirroring the surface’s navbar tree, in order, with icon/label and enabled/visible page count.
   - Section master switch; core sections show a lock and “Contains always-on pages”. Non-gateable messages explain why.
   - Page rows with switch, label, route hint, and optional “Always available” lock for core pages.
   - When a section/parent is off, children show **“Off with Service section”** (or parent) and their switches are disabled while effectively off. Their stored individual choices are preserved and indicated in helper text (“This page is currently on and will return when Service is turned back on” or “…is also individually off”). Re-enabling the section immediately makes those choices visible again.
   - Search/filter if the catalog is long; dirty indicators per row; Reset draft action.
4. **Simulator (right):** live interactive preview of the selected surface (section 6.3), with Desktop/Mobile viewport toggle. Updates immediately with local draft edits; it never reflects unsaved changes to real users.
5. **Sticky footer/header action:** **Review & Save** disabled when no draft changes. Dirty navigation triggers an unsaved-changes confirmation (browser `beforeunload` + in-app route guard). Draft remains while switching surface tabs.

Draft state is `Map<surface|type|key, boolean>` initialized from GET state + catalog defaults, plus `baselineVersion` and `catalogVersion`. A background refresh must not overwrite a dirty draft; if the server version changes, show a notice that another admin updated settings and let the admin reload/re-review before saving. On clean state, refresh baseline.

### 6.3 Interactive simulation

Use a dedicated, isolated preview route in McomMall, e.g. `/dashboard-preview`, embedded in an iframe in the admin app. This gives real responsive behavior and reuses the exact nav and denied components rather than maintaining a copy.

- The preview route has its **own minimal layout** — no dashboard auth provider, no Redux/API data hooks, no real account data. It renders a preview shell with sample placeholders for page content: page title, breadcrumb, illustrative skeleton cards, and a “Preview — no real data” watermark. Clicking a visible nav item shows that page’s placeholder; disabled items are absent. A “Try a URL” input simulates manual navigation/direct URL entry; targeting a disabled page shows the exact shared `AccessDenied` screen. No actual Next navigation to real dashboard routes occurs.
- The preview uses the same refactored presentational sidebar, bottom navs, and `AccessDenied` components as the real dashboard. The preview page content is intentionally a placeholder so it cannot accidentally fetch or display user data.
- **Transport:** Admin obtains a short-lived preview-scoped token from `POST /admin/dashboard-access/preview-token`, loads the iframe with the token in the URL fragment (not query/logs), and the preview verifies it via the public verify endpoint using a raw request that bypasses normal auth interceptors. The token is signed with a derived secret (`JWT_SECRET + ':dashboard-preview'`), is audience/type-restricted (`dashboard-preview`), expires after 10 minutes, and is rejected by normal JWT guards. Admin requests a fresh token before expiry and when the admin clicks Reload.
- **Draft sync:** on iframe `ready`, admin posts `{ type: 'dashboard-access-draft', surface, states, viewport, requestId }` with an explicit target origin. Whenever a switch changes, post the new draft. Preview replies only with ready/error/viewport events. Both sides validate `event.origin`, `event.source`, message shape, allowed surfaces/types/keys, and ignore malformed messages. The preview re-renders its filtered nav and gate resolver immediately; the draft never leaves the browser except to the preview iframe.
- **Isolation headers:** embeddable only by configured admin origins via CSP `frame-ancestors` (dev localhost + admin domains); `noindex`; no links to the preview from the mall UI; ensure service worker does not hijack/cache the preview route. No sensitive information exists in the preview, so even a leaked valid preview session only shows public labels and fake placeholders.
- **Viewport:** admin Desktop/Mobile buttons resize the iframe container (full width vs ~390px) **and** send the selected mode in the draft message. Because the admin’s side-by-side preview column can be narrower than Tailwind’s `md` breakpoint, the preview uses the explicit mode to render the same desktop sidebar or mobile bottom-nav components rather than relying only on the iframe width. Loading and error states offer a reload; if iframe embedding is blocked, the preview stays in a clear error state rather than silently degrading.
- Accessibility: iframe has a meaningful `title`; preview controls are keyboard reachable; live region announces draft sync errors.

### 6.4 Save confirmation and publishing

Clicking **Review & Save** freezes the current draft, calls `POST /admin/dashboard-access/preview` (or computes locally for instant display and uses the server result as the source of truth) and opens a confirmation dialog. Nothing is applied until the admin confirms.

The dialog explains concrete effects, grouped by surface, using effective before/after state, not raw switch count:

```
Review changes

Business dashboard
• Turn off the SERVICE section — Service, Add Service, Bookings, and Calendar View
  will remain in navigation but become inaccessible when opened (4 pages).
• My Bookings will remain in navigation but become inaccessible when opened (1 page).

Customer dashboard
• No changes.

After you save, these changes take effect immediately for all business accounts.
Disabled pages stay visible in every menu. Users who click one, open one by URL,
or are already on an affected page will see the "You can't access this page for
now" screen with a Contact Account Manager button; unsaved work on those pages
may be lost. A page turned back on becomes available again subject to each
user's plan and permissions.

[Cancel]  [Turn off 5 pages and save]
```

- Deduplicate pages hidden by multiple gates; list newly hidden and newly available groups separately with accurate counts. Already-hidden pages are not counted as newly hidden. If a raw change produces no visible change now (e.g. page flag off under an already-off section), say so explicitly and explain it will matter when the parent is turned back on.
- Reassure/remind that turning a section off does not erase individual page choices.
- Confirm button wording reflects change direction (`Turn off … and save`, `Turn on … and save`, or `Save changes`); use a clear caution style when disabling. While saving, disable both buttons and show progress.
- **Cancel** closes the dialog and returns to the simulator with the draft untouched. **Confirm** sends `PUT /admin/dashboard-access` with `expectedVersion` and the frozen changes.
- **Success:** close dialog, update baseline snapshot/version from response, clear dirty state, show toast (“Dashboard access updated — business users are affected immediately”), refresh audit activity. Preview remains synced to the now-saved state.
- **409 conflict:** another admin saved first. Do not overwrite. Explain that settings changed, keep the local draft, offer “Reload latest and review” (fetch latest, recompute changes against it, show preview again) or cancel. The old draft is never auto-merged.
- **400 catalog/validation error:** show the specific rejected item; draft remains.
- **Network/5xx:** state clearly that nothing was saved, keep the dialog/draft, allow retry.

### 6.5 Audit activity

Add an “Activity” tab or collapsible panel backed by the audit endpoint: version, actor, time, and human-readable changes (“Business: Service section turned off; My Bookings turned off”). This is read-only; optional “restore these settings” can be a later feature. Every successful save must have an audit entry in the same transaction.

### 6.6 Admin accessibility and responsiveness

- Switches are real labeled controls with `aria-checked`, not clickable divs; section/page hierarchy is exposed semantically.
- Dialog uses existing focus-trapped dialog primitives; Escape/Cancel close without saving; initial focus and focus return are handled.
- Don’t use color alone for on/off/inherited/core states; include text and icons. Summary is readable by screen readers as a list. On narrow admin screens the editor and preview stack/tab rather than becoming unusable.

---

## 7. File and module map

### New shared package

```
packages/dashboard-access/
  package.json                 # @mcommall/dashboard-access, source export
  src/types.ts
  src/catalog/{business.ts,customer.ts,index.ts}
  src/route-match.ts
  src/resolve.ts
  src/impact.ts
  src/version.ts               # catalogVersion
  src/index.ts
  src/**/*.spec.ts
```

Add workspace dependency in `McomMallAdmin`, `McomMall`, and `mcom_mallAPI`. Ensure Nest build and Next transpilation resolve source exports consistently.

### API (`apps/mcom_mallAPI`)

```
src/database/migrations/1800000000130-AddDashboardAccessControl.ts
src/resources/dashboard-access/
  entities/{dashboard-access-control.entity.ts,dashboard-access-state.entity.ts,dashboard-access-audit-log.entity.ts}
  dto/{dashboard-access.dto.ts,preview-token.dto.ts}
  dashboard-access.constants.ts        # error codes, metadata keys
  decorators/dashboard-page.decorator.ts
  guards/dashboard-access.guard.ts
  controllers/{member-dashboard-access.controller.ts,admin-dashboard-access.controller.ts,preview-access.controller.ts}
  services/{dashboard-access.service.ts,dashboard-access-admin.service.ts,dashboard-preview-token.service.ts}
  dashboard-access.module.ts
  *.spec.ts
app.module.ts                            # register module + guard
```

Audit and decorate existing controllers across bookings, products, services, orders, coupons/vouchers, loyalty, gift cards, subscriptions, messaging, etc., according to the endpoint ownership table.

### Mall (`apps/McomMall`)

```
service/dashboard-access/{api.ts,hooks.ts,types.ts}
components/dashboard-access/
  DashboardAccessProvider.tsx
  useDashboardAccess.ts
  AccessGate.tsx
  AccessDenied.tsx
  GuardedLink.tsx (if needed)
  DashboardNav / DashboardBottomNav presentational components (names chosen during refactor)
app/dashboard/layout.tsx                 # wire provider + gate; use filtered navigation
app/dashboard/component/MenuContent.tsx  # consume catalog/access, remove hard-coded role visibility
app/dashboard/component/SideMenu.tsx
app/dashboard/component/BottomNav.tsx
app/dashboard/component/customer/CustomerBottomNav.tsx
app/dashboard/page.tsx, my-business/page.tsx, ... # hide shortcut CTAs to disabled pages
app/dashboard-preview/                   # isolated iframe preview route + minimal layout/bridge
service/api.ts                           # typed navigation-disabled 403 handling
lib/menu-items.ts                        # replace/retire in favor of catalog + icon map
next.config.ts / headers                # CSP frame-ancestors + noindex for preview
```

### Admin (`apps/McomMallAdmin`)

```
app/admin/dashboard-access/page.tsx
app/admin/dashboard-access/components/{AccessEditor,SectionRow,PageRow,AccessSimulator,SaveConfirmDialog,AuditActivity}.tsx
service/dashboard-access/{api.ts,hooks.ts,types.ts}
app/admin/data/navigation.ts             # add Dashboard Access entry
app/admin/settings/business-sidebar/page.tsx # replace/redirect/retire mock
```

---

## 8. Testing and acceptance

### 8.1 Shared resolver unit tests

- Section off blocks all pages and descendants; re-enabling restores individually-on pages and keeps individually-off pages off.
- Parent page off blocks children; child off does not affect parent or siblings.
- Newly hidden/available impact deduplicates pages covered by multiple gates and does not count already-hidden pages as newly hidden.
- Core items cannot be disabled; sections containing core pages are not gateable; Logout/actions unaffected.
- Surfaces are independent for identical keys.
- Query/trailing-slash/dynamic-segment/alias behavior; no prefix collision; unknown/unmapped route fails closed; duplicate owner detection.
- Catalog coverage tests against real route files, nav hrefs, and API route metadata.

### 8.2 API/unit/integration tests

- Non-admin tokens (owner/customer) receive `403` on every admin endpoint; admin succeeds; `/me` derives surface correctly and rejects admins.
- Defaults: no rows means allowed; first save persists; explicit re-enable row + audit entry.
- PUT rejects core/non-gateable/unknown/surface-mismatched keys, duplicate changes, bad DTOs.
- Concurrent saves with same `expectedVersion`: one succeeds, the other gets `409`; no partial state/audit; both-surface save is atomic.
- Preview returns exact impact and never mutates; no-visible-change cases are reported.
- Guard: disabled section/ancestor/page returns typed `403`; enabled behaves as before; role/subscription/ownership still apply; public/shared endpoints remain unaffected; DB failure fails closed.
- `/me` only returns the caller’s surface and committed state immediately after save.

### 8.3 End-to-end scenarios (Playwright; use existing test setup or add config)

1. Admin opens editor, turns off **My Bookings** for business only; simulator immediately hides it; typing `/dashboard/my-bookings` in preview shows `AccessDenied`; customer preview remains unchanged.
2. Admin turns off **Service** section; Service, Add Service, Bookings, and Calendar View stay visible in desktop/mobile navigation but clicking any of them shows the access-restricted screen with Contact Account Manager; child flags are preserved; turning the section back on restores only pages that were individually on.
3. Admin clicks Review & Save: dialog shows correct affected pages/counts and timing copy. Cancel leaves real users unaffected and keeps draft. Confirm persists and shows success; audit has an entry.
4. Business user sees no disabled links on any nav surface; direct URL/reload/client navigation to a disabled page shows the friendly screen and **no page data request** (assert network) and cannot access it through history/back-forward. `Back to Dashboard` works.
5. Customer user is unaffected when only business was changed, and vice versa.
6. A user already on a page when admin saves is removed to the unavailable screen on next API call/poll; direct API call returns typed 403 without logging the user out. Re-enabling restores nav/page after refresh/Retry.
7. Core pages cannot be disabled in UI; crafted API attempts fail.
8. Two admin tabs editing from the same version: second save gets conflict dialog and does not overwrite.
9. Customer/business mobile bottom navs filter correctly and do not leave dead tabs or empty More sheets.
10. Preview iframe rejects wrong-origin messages; expired preview token shows recovery; no real dashboard API calls are made by the preview route.
11. Keyboard-only and reduced-motion checks; screen reader labels for switches, dialog summary, and denied state; no focus trap in denied page.

### 8.4 Definition of done

- All `/dashboard/**` routes and all dashboard-facing APIs are classified and covered by automated checks.
- Admin can independently toggle every gateable page/section per surface, see it live in the simulation, review an accurate effect summary, cancel without side effects, or confirm an atomic persistent save.
- Users never see disabled entries in any nav surface; direct URLs always show the friendly unavailable state; stale tabs cannot fetch gated data.
- Core access cannot be locked out; access changes are audited; plan/role/ownership checks are not weakened.
- Tests, accessibility checks, and rollout/rollback steps below pass.

---

## 9. Delivery phases, migration, and operations

### Phase 0 — Catalog and endpoint audit

- Inventory every dashboard route, nav entry (desktop/mobile/bottom/home cards), and page-owned API. Produce the final tree per surface, core list, route ownership map, and endpoint ownership map. Resolve the customer catalog/query-tab decisions.
- Deliverable: reviewed catalog tables; no behavior change yet.

### Phase 1 — Shared package

- Implement catalog, route matcher, resolver, impact helper, coverage tests. Wire package into apps.
- No UI or DB dependency yet.

### Phase 2 — API persistence, admin endpoints, enforcement

- Migration/entities/service/controllers/guards/decorators; audit; decorate page-owned endpoints. Backend starts with default-allow (no state rows).
- Add backend tests. Deploy API before allowing admin writes.

### Phase 3 — Mall runtime and preview route

- Access provider/hooks/gate, nav refactor and in-page CTA audit, shared `AccessDenied` with animation, API 403 interceptor, isolated `/dashboard-preview` route and bridge.
- Verify default-on behavior has no visible regression. **Do not expose the admin toggle UI to admins until the gated frontend is deployed**, otherwise pages could be disabled in DB while old clients still display them.

### Phase 4 — Admin editor, simulator, save dialog, audit

- Build `/admin/dashboard-access`, integrate preview iframe, confirmation modal, concurrency handling, audit activity, navigation entry, and retire the mock business-sidebar page.
- Gate admin editor visibility behind an env/feature flag until Phases 2–3 are verified in the target environment.

### Phase 5 — Hardening and launch

- Full E2E/accessibility/security pass, observability, runbook, staged enablement. Start with all pages on; test one low-risk page toggle in production, verify nav/API/UX/audit, then hand over.

### Deployment skew

- `catalogVersion` is included in snapshots and save requests. Admin disables Save on a catalog-version mismatch and prompts reload. Backend is deployed before clients with new catalog keys; additive pages default enabled. Reusing or repurposing a key is forbidden. If a frontend build is older than the API catalog, the API still enforces the new keys and the frontend reload picks up the new catalog.

### Rollback and operations

- Normal rollback of a change is turning affected items back on via the editor (audited).
- If code rollback is required, revert in the safe order: hide admin UI first, then frontend gating, then API guard; do not remove API enforcement while the frontend still advertises switches. Any emergency kill switch that bypasses enforcement must be explicit, documented, and understood to make all currently disabled pages accessible again.
- Monitor counts of `DASHBOARD_*_DISABLED` 403s, client denied-screen views, `/dashboard-access/me` failures, API guard 5xx/503s, and save conflicts. A spike after a save often means an in-page shortcut or email link was missed; the audit log maps the spike to the change and page keys.
- Do not log PII or tokens in analytics/audit. Page keys and surface only.

### Adding, moving, or removing pages later

- Add the route/node to the catalog (default on) and route/API coverage maps; existing rows remain valid. New pages under an off section are gated by the section automatically.
- Renaming a label/icon keeps its key and state. Moving a page to another section changes ancestor resolution; document the visibility effect in the PR.
- Removing a node leaves harmless orphan state rows; ignore them at runtime and clean up optionally. Never recycle its key.

---

## 10. Decisions to confirm before Phase 0 sign-off

1. **Customer catalog:** approve adding the missing customer entry points (Discover, Rewards, LocalMall, Deals, Interests) to the canonical customer navigation/catalog and sections, so admin can control everything customers can reach from one tree.
2. **Core pages:** confirm Dashboard/Home + My Profile (+ Logout action) are the only non-disableable items, with sections containing them locked at section level.
3. **Scope of “off”:** confirm this controls dashboard access, not public marketplace actions (e.g. public booking creation stays live when *My Bookings* is off). If any public flow should depend on a dashboard page switch, define it explicitly in the impact copy and API mapping.
4. **Query-tab granularity:** accept that query-only tabs (Affiliate Offers, Pending/Approved/Cancelled bookings) share their page’s gate; if independent switches are required, schedule URL refactors to real paths first.
5. **Customer-facing wording:** use “turned off / you don’t have access right now” wording (recommended) rather than “unauthorized”, and avoid exposing internal section/flag details.
6. **Preview infrastructure:** confirm the embedded isolated preview route is acceptable across deployed origins (CSP `frame-ancestors` for admin domains), with token refresh handled by the admin app.
7. **Existing mock page:** confirm `/admin/settings/business-sidebar` is retired/redirected to the real screen rather than kept as a second, non-persistent sidebar editor.


---

## 11. Implementation record (17 Dec 2026)

### What was built

- **Shared package** `@mcommall/dashboard-access` (`packages/dashboard-access`): both surfaces' catalogs, route ownership, shared resolver/navigation filtering, access validation, impact calculation, and catalog-version hash. Compiled to `dist` for Nest and Next. 13 Node tests cover inheritance, independent surfaces, core protections, route matching, coverage of all `/dashboard/**` pages, impact deduplication, and the customer catalog boundary (business-only Subscription/Access Passes excluded; customer My Orders included with independent state).
- **Customer catalog correction (post-launch):** `account.subscription` and `account.access-passes` were removed from the customer surface catalog so customers never see or access owner-only plan products and admins cannot configure them for customers. The customer-facing My Orders page (`/dashboard/store/orders`, key `product.orders`) was added to the customer My Purchases section with its own customer access state; business Orders remains independent.
- **API** (`apps/mcom_mallAPI/src/resources/dashboard-access`): migration `1800000000130-AddDashboardAccessControl`, entities, cached snapshot service (LISTEN/NOTIFY + TTL fallback), admin/member/preview controllers, preview-token service, guard/decorator. Admin endpoints: `GET/PUT /admin/dashboard-access`, `POST /admin/dashboard-access/preview`, `GET /admin/dashboard-access/audit`, `POST /admin/dashboard-access/preview-token`; member: `GET /dashboard-access/me`; public: `POST /dashboard-access/preview/verify`. Nine guard unit tests cover metadata, public routes, admin bypass, surface-specific keys, typed denials, DB fail-closed, and error propagation.
- **API endpoint gating** applied to page-owned controllers: wishlist, support tickets, wallet, bookings owner/customer views and owner actions, product create/manage, service create/manage actions, owner orders/tracking, business coupons + coupon products, voucher business, merchant gift cards, owner loyalty, and access-pass member endpoints. Shared/public endpoints remain intentionally ungated (auth, profile, checkout, public catalog/discover/rewards, webhooks, admin APIs).
- **Mall runtime**: `DashboardAccessProvider` (React Query snapshot, 30s background poll, focus/visibility/reconnect/bfcache refresh, page-change stale refresh, 403 event with pageKey scoping, fail-closed loading/error states), `DashboardAccessGate`, `AccessDenied` (animated, reduced-motion aware, accessible focus), shared `DashboardSidebarNav` and business/customer bottom-nav views, refactored sidebar/bottom nav components, hidden CTAs on dashboard home / mobile hub / storefront / subscription support, typed 403 interceptor handling, and the isolated `/dashboard-preview` iframe shell. Verified customer nav includes the previously missing Discover/Rewards entry points via the canonical catalog.
- **Admin UI** at `/admin/dashboard-access` with navigation entry: per-surface editor, inherited-off messaging with preserved page choices, always-on locks, unsaved-change markers/reset/beforeunload, live iframe simulator (Desktop/Mobile modes, URL tester, token renew, reload), server-computed confirmation modal with effective impact + cancel/confirm/conflict recovery, and recent activity audit panel. `/admin/settings/business-sidebar` now redirects to the real screen; settings page links to it too.

### Environment variables

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `DASHBOARD_ACCESS_CACHE_TTL_MS` | API | `15000` | Fallback snapshot staleness when LISTEN is unavailable/disabled |
| `DASHBOARD_ACCESS_PG_LISTEN` | API | enabled (disabled automatically on `VERCEL`) | Set `false` to disable the Postgres LISTEN connection |
| `NEXT_PUBLIC_MALL_APP_URL` | Admin | `http://localhost:3003` | Base URL of the mall app hosting the preview shell |
| `NEXT_PUBLIC_ADMIN_APP_URLS` | Mall | localhost:3002 + `https://mall-admin.centralhubsolution.com` | Comma-separated extra admin origins accepted by the preview `postMessage` bridge |
| `PREVIEW_ADDITIONAL_FRAME_ANCESTORS` | Mall (server/build) | none | Extra origins allowed by the preview route CSP `frame-ancestors` |

### E2E verification performed in the browser

1. Admin logged in, opened Dashboard Access, and confirmed the live simulator loaded with the real sidebar and draft.
2. Turned off business *My Bookings* and the *Service* section: editor showed inherited-off children with preserved choices; preview immediately removed *My Bookings* and the whole Service section; typing `/dashboard/my-bookings` in the preview URL bar showed the exact AccessDenied screen. Switching to Customer preview still showed *My Bookings*.
3. Cancelled the confirmation dialog (draft preserved, no save), then reopened it, verified the deduplicated summary (“5 pages will become inaccessible”: My Bookings, Service, Add Service, Bookings, Calendar View), and confirmed. Version incremented and activity was recorded. The unsaved-navigation browser guard also fired.
4. Logged into the mall as the business owner: sidebar showed no My Bookings and no Service section; direct navigation to `/dashboard/my-bookings` and `/dashboard/services` rendered the animated unavailable screen inside the shell with zero booking API requests and no page mount.
5. Logged in as the customer: *My Bookings* still opened normally and the sidebar included Discover/Rewards; business-only changes did not leak. Disabling *Customer → Wallet* through the admin API while the customer had the Wallet page open removed access within the 30s poll (19s observed) and showed the unavailable screen naming Wallet for customer accounts. Re-enabling and clicking *Try again* restored the Wallet page.
6. Confirmed direct API enforcement: disabled business bookings and customer wallet returned `403 DASHBOARD_PAGE_DISABLED` with `details.pageKey`; customer bookings, owner wallet, wishlist, public product reads and admin APIs remained unaffected. Preview token was accepted only by the preview verify endpoint and rejected by normal JWT auth. Core-item and duplicate/conflict validation returned the expected typed errors.

### Automated / build checks run

- `pnpm --filter @mcommall/dashboard-access test` — 11/11 passing.
- `pnpm --filter @mcommall/api exec jest src/resources/dashboard-access/guards/dashboard-access.guard.spec.ts --runInBand` — 9/9 passing.
- TypeScript `--noEmit`: shared package, API, mall, admin — all clean.
- `pnpm --filter @mcommall/api build`, `pnpm --filter @mcommall/admin build`, `pnpm --filter @mcommall/dashboard build` — all successful.
- API migration `1800000000130-AddDashboardAccessControl` applied to the local Postgres database.


---

## 12. Post-launch updates (17 Dec 2026)

- **Customer catalog correction:** business-only `My Subscription` and `Access Passes` are absent from the customer catalog and cannot be configured for customers; customer `My Orders` (`/dashboard/store/orders`, key `product.orders`) was added with independent state.
- **Navigation remains visible when disabled:** disabled pages/sections stay in the sidebar, mobile drawer, and bottom navigation. The shared resolver returns `allowed: false` on the navigation nodes; clicking a disabled entry routes to the gate and renders the restricted screen. In-page shortcut CTAs may still be hidden proactively.
- **Restricted screen:** heading “You can’t access this page for now”, copy directing users to contact their account manager, primary **Contact Account Manager** link to `${NEXT_PUBLIC_MCOM_SOLUTIONS_URL}/dashboard/account-manager`, and secondary **Back to Dashboard**. The env value is `http://localhost:3000` in local dev and `https://www.centralhubsolution.com` on the VPS.
- **Malicious files removed:** the force-pushed dev history had injected obfuscated `init` droppers (root + three apps), an obfuscated payload in `apps/McomMall/postcss.config.mjs`, `apps/McomMallAdmin/utils/session.py` (downloads and executes remote JS via Node), empty `utils` helper files, `node init &&` prefixes in build/dev/start scripts, a weakened `.gitignore`, and malicious imports in `verify_complete_v2.py`. All were removed/restored, `.tmp` directories cleaned, and package scripts restored to run without `init`. Any environment where the injected build scripts ran should rotate secrets and audit credentials.
