# Business Dashboard UI Unification & Reusable Components Plan

**Goal:** Give the business dashboard one consistent visual language and a reusable set of UI building blocks — starting with a dynamic, responsive **DataTable**, a shared **EmptyState**, and unified **modals, buttons, search bars, dropdowns, pagination, page headers, and status badges**.

**Scope of this document:** Audit findings + proposed design system + component specifications + phased migration plan. No code changes yet.

---

## 1. Scope

### In scope (Phase 1–5)

Business-owner surfaces inside `apps/McomMall/app/dashboard/**`, plus shared primitives in `apps/McomMall/components/ui`.

Main business areas:

| Area | Routes |
|---|---|
| Catalog | `/dashboard/store/products`, `/dashboard/store/products/add-product`, `/dashboard/store/products/edit/[id]`, `/dashboard/services`, `/dashboard/services/add-service`, `/dashboard/services/edit/[id]`, `/dashboard/product/[id]` |
| Sales | `/dashboard/store/orders`, `/dashboard/bookings`, `/dashboard/bookings/calendar-view`, `/dashboard/bookings/qr-scanner` |
| Coupons & Vouchers | `/dashboard/coupons/**`, `/dashboard/coupons-vouchers`, `/dashboard/vouchers/**`, `/dashboard/voucher-coupons` |
| Deals & Gift Cards | `/dashboard/deals`, `/dashboard/deals/create`, `/dashboard/gift-card/**` |
| Loyalty | `/dashboard/loyalty/**` |
| Marketing | `/dashboard/ad-campaign`, `/dashboard/add-campaign`, `/dashboard/add-new-add`, `/dashboard/promotions`, `/dashboard/marketing/**` |
| Finance | `/dashboard/wallet`, `/dashboard/cashback`, `/dashboard/settings/billing`, `/dashboard/settings/invoices`, `/dashboard/subscription`, `/dashboard/my-subscription` |
| Account/Support | `/dashboard/settings/**`, `/dashboard/my-profile`, `/dashboard/my-business`, `/dashboard/support-tickets`, `/dashboard/access-passes`, `/dashboard/messages` |

### Follow-up (Phase 6)

Customer-role pages that share the `/dashboard` shell (`/dashboard/discover`, `/dashboard/localmall`, `/dashboard/rewards`, `/dashboard/interests`, `/dashboard/history/**`, `/dashboard/my-bookings`, `/dashboard/wishlist`). They use the same layout but have a distinct consumer visual style and many custom overlays. They should adopt the new primitives after business pages are stable — with the exception of shared layout/theme tokens which apply automatically.

### Out of scope for now

- Public marketplace/marketing pages (must remain untouched visually; note `apps/McomMallAdmin` has identical copies of `components/ui/*` — a future `@mcommall/ui` package opportunity, not a prerequisite).
- Backend/API changes and data-fetching rewrites.

---

## 2. Audit Findings

### 2.1 Stack baseline

- Next.js 16 / React 19 / Tailwind CSS v4.
- `shadcn/ui` configuration exists (`components.json`, style `new-york`) with Radix primitives in `apps/McomMall/components/ui` (53 files) — button, dialog, alert-dialog, dropdown-menu, select, command, table, pagination, input, card, badge, tabs, etc.
- `lucide-react` icons, `sonner` toasts, `framer-motion`, `class-variance-authority`, `tailwind-merge`.
- Existing `components/ui/table.tsx` is the unstyled shadcn primitive — good foundation, but too low-level for the variety of dashboard tables.
- Global theme has default neutral `--primary` (black) in `:root`, while the product brand accent is orange (`--primary-container: #ff6904` in onboarding tokens). Pages compensate with hard-coded reds/oranges/blues.

### 2.2 High-level metrics

| Metric | Current state |
|---|---|
| Dashboard route pages | 93 `page.tsx` files, 237 TSX files under `app/dashboard` |
| Data tables | 30 files render tables: **15 use `components/ui/table`**, **15 hand-roll raw `<table>`** |
| Responsive table CSS hacks | 3 separate `<style jsx global>` blocks (products, orders, wallet/withdraw) + dead/undefined classes in services |
| Modal/dialog usage | 28 dashboard files import `Dialog`, 13 files use `AlertDialog`, 4+ bespoke overlay modals, 15+ customer overlays (Phase 6) |
| Dialog styling | 40+ distinct `DialogContent` className strings (widths 400px→5xl, radii `rounded-lg`→`rounded-[2.5rem]`, mixed `p-0` custom layouts) |
| Buttons | 112 files import `Button`, but ~380 raw `<button>` tags and **600+ hard-coded `bg-{color}-{n}` utility overrides** across dashboard TSX |
| Selects | 19 files use Radix `Select`; 11 files still use native `<select>` |
| Search inputs | ~30 search placeholders across ~25 files with at least 4 different markup patterns |
| Pagination | 12 files implement pagination with 3+ different styles; only orders uses the shared marketplace wrapper |
| Empty states | 20+ ad-hoc empty states; some are just a single table row of text |

### 2.3 Tables — detailed findings

There are two parallel table systems and several duplicated responsive hacks:

1. **`components/ui/table` users (15 files):**
   - `store/products/page.tsx`, `services/page.tsx`, `store/orders/page.tsx`, `ad-campaign/components/CampaignsTable.tsx`, `coupons/analytics/components/SalesAndRedemptions.tsx`, `gift-card/analytics/components/SalesAndRedemptions.tsx`, `gift-card/analytics/page.tsx`, `vouchers/analytics/components/VoucherTransactionHistory.tsx`, `voucher-coupons/page.tsx`, `coupons-vouchers/page.tsx`, `loyalty/offers/components/offers-manager.tsx`, `history/reward-history/page.tsx`, `wishlist/page.tsx`, `store/products/components/VariantManager.tsx`, `SizeGuideBuilder.tsx`.

2. **Raw `<table>` users (15 files):**
   - `cashback/components/CashbackHistoryTable.tsx`, `cashback/components/TerminalCashback.tsx`, `component/Tables.tsx`, `coupons/sold/page.tsx`, `gift-card/page.tsx`, `loyalty/members/page.tsx`, `settings/billing/page.tsx`, `settings/invoices/page.tsx`, `subscription/page.tsx`, `vouchers/[id]/analytics/page.tsx`, `vouchers/sold/page.tsx`, `wallet/component/Withdraw.tsx`, and 3 wizard steps (`shipping/Step6ShipStationConfig`, `shipping/Step7ServiceMapping`, `Step8Finalize`).

Key problems:

- **Fragile responsive hacks:**
  - `store/products/page.tsx` injects `<style jsx global>` for `.mobile-table-card` / `.mobile-table-cell` at max-width 767px.
  - `services/page.tsx` reuses those same class names but does **not** define the CSS — it only works if the products page CSS was already injected in the session. Real mobile bug.
  - `store/orders/page.tsx` injects a **different** `.responsive-table` hack (`data-label` stacked rows) at max-width 1023px.
  - `wallet/component/Withdraw.tsx` injects yet another copy of `.responsive-table` at max-width 639px.
- **No standard table chrome:** container radii and borders vary (`rounded-lg`, `rounded-xl`, `rounded-3xl`, `rounded-[2.5rem]`), header backgrounds vary (`bg-gray-50`, `bg-slate-50/30`, `bg-muted/50`), text sizes range from `text-xs` to `text-lg` (e.g. `CampaignsTable` uses `text-lg` in header/body).
- **Loading/error/empty are afterthoughts:**
  - Some render a bare `Loading...` table row; some render spinners outside the table; some have no loading state.
  - Empty states are single table rows (`"No products found. Try adjusting your filters."`, `"No services found."`, `"No orders found."`) or custom blocks with different styling.
  - `CampaignsTable` has all three states trapped inside `TableRow`s.
- **Missing shared behaviors:** row selection/bulk actions are re-implemented in products, services, orders; search/filter toolbars are duplicated; sorting is absent; row action dropdowns are copy-pasted.
- **Pagination mismatches:** orders uses server pagination + shared `Pagination` wrapper; bookings/my-bookings/vouchers/gift-card/coupons analytics duplicate `ui/pagination` wiring inline; cashback uses custom Previous/Next buttons; some lists have no pagination at all.
- **Dead/duplicated helper:** `app/dashboard/component/Tables.tsx` contains legacy pseudo-tables (`RecentActivityTable`, `ListingPackageTable`) using bordered divs.
- **Nested page wrappers:** layout already owns scroll + padding (`dashboard/layout.tsx` main content wrapper with `overflow-y-auto` and `p-5`/`p-2`), yet most pages add another `min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8` wrapper → double padding and unnecessary nested scroll heights.

### 2.4 Empty states — detailed findings

No shared `EmptyState` component exists (there is only a page-specific `app/(public)/search/EmptyState.tsx`). Current examples:

| Page | Current empty state |
|---|---|
| Products | Table row text: `No products found. Try adjusting your filters.` |
| Services | Table row text: `No services found.` |
| Bookings | Plain centered `<h3>No bookings found</h3>` + paragraph; no icon/CTA |
| Orders | Table row: `No orders found.` |
| Coupons | Custom `col-span-full` dashed box: `No active coupons` |
| Coupons sold | Icon + title + description (custom) |
| Vouchers | Custom `No Voucher Campaigns`, `No vouchers redeemed yet.` (plain text) |
| Vouchers sold/products | Plain text `No vouchers sold yet...`, `No voucher products found.` |
| Gift card | Plain text `No gift cards issued yet.` / `No sales recorded yet.` |
| Loyalty members | Custom icon block `No loyalty members yet`; `No points activity yet` plain text |
| Loyalty overview | Plain `No offers yet.`, `No points activity recorded yet.` |
| Wallet | Plain `<p>You do not have any approved withdraw yet.</p>`; `WalletSummary` uses an empty-state-like card `No wallet data found` |
| Cashback | Large icon circle + `No History Yet`; terminal cashback has 2 custom variants |
| Invoices | Plain paragraph `No invoices match the selected filters.` |
| Marketing | Custom blocks: `No partner deals yet`, `No owners found matching ...`, `No active links yet.` |
| Support/messages | Custom rows: `No conversations found`, etc. |
| Wishlist (customer) | Large custom empty page `Your wishlist is empty` |

Issues:
- Visual weight ranges from a single line of gray text to huge full-width dashed panels.
- Same semantic state rendered 20 different ways.
- Empty (no data at all) and "filtered to zero results" are not distinguished; filtered states lack a `Clear filters` action.
- Missing primary CTAs on collection pages (e.g. add product/service, create coupon, browse marketplace).
- Icons/styles use mixed `text-gray-300`, `text-slate-400`, `bg-orange-50`, dashed circles, etc.

### 2.5 Modals — detailed findings

- Most dialogs use `components/ui/dialog.tsx`, which is fine as a primitive, but pages pass arbitrary `className` to `DialogContent` for size/padding/radius, producing 40+ variants (e.g. `sm:max-w-[425px]`, `sm:max-w-5xl max-h-[85vh] overflow-y-auto`, `rounded-[2.5rem] p-0 border-none shadow-2xl`, `rounded-3xl p-6 md:p-8`).
- Inconsistent internal structure: some have `DialogHeader`/`DialogFooter`, some don't; header typography varies (`text-lg font-bold` vs default); close button sometimes custom; scrolling is handled ad hoc (`max-h-[90vh] overflow-y-auto` repeated).
- Bespoke overlays bypassing Dialog a11y/focus management:
  - `store/products/components/wizard/lib/ProductStatusModal.tsx` — raw `fixed inset-0` modal with its own header/buttons.
  - `history/gift-card/components/ReloadModal.tsx` — raw `fixed inset-0` for payment step.
  - `loyalty/offers/new/page.tsx` — custom `fixed inset-0` overlay.
  - `cashback/components/campaign-cashback/CampaignTimer.tsx` — custom overlay.
  - Customer-role screens: `DiscoverLocal.tsx` (7 overlays), `RewardsView.tsx` (4), `EventsView.tsx`, `DiscoverFilterPanel.tsx`, `MobileDashboardHub.tsx` (Phase 6).
- Multiple competing "success/status" modals: `components/ui/SuccessDialog.tsx`, `components/ErrorDialog.tsx`, `ProductStatusModal`, `SuccessCampaignDialog`, `SuccessDialog`/`UpdateSuccessDialog` in products, `PaymentSuccessDialog`, `UploadSuccessDialog`, etc.
- Delete/destructive confirmations are inconsistent: some use `AlertDialog`, others custom state/dialogs; button labels vary (`Delete` vs `Deleting...` without spinner).
- `DialogContent` default `sm:max-w-lg` gets overridden everywhere because there is no size API.

### 2.6 Buttons — detailed findings

- `components/ui/button.tsx` is a standard shadcn button with `default` (uses black `--primary`), `destructive`, `outline`, `secondary`, `ghost`, `link` and sizes `default/sm/lg/icon`.
- Business pages override colors directly on `Button` via `className`:
  - `store/products/page.tsx` → `bg-red-600 hover:bg-red-700 text-white` for "Add new product".
  - `store/services/page.tsx` → same red for "Add new service".
  - `store/orders/page.tsx` → `bg-orange-600 hover:bg-orange-700 text-white` for Export.
  - `coupons/page.tsx` → raw button/link with `bg-orange-600`; other pages use gradients, blue/indigo/emerald buttons, inline shadow classes.
- ~380 raw `<button>` elements used for tabs, action rows, custom cards, etc. Some are legitimate custom controls, many should be `Button variant="ghost"/"outline"` or `Tabs`.
- No `loading` prop convention (pages hand-write `{isDeleting ? 'Deleting...' : 'Delete'}` and spinner placement).
- No warning/success/brand variants; no `xs` or `icon-sm` sizes.

### 2.7 Search bars — detailed findings

Patterns vary:

1. `Input` + separate search `Button` (products, services) — button is redundant for live filtering.
2. Relative wrapper + raw `<input>` + absolute `<Search>` icon (orders, invoices, loyalty members, loyalty customer, etc.) with copied classes.
3. `Command`/`CommandInput` comboboxes for searchable selectors (ad-campaign filters, loyalty earning, variant manager, offer form, Step7Partnership).
4. Plain `Input` with placeholder only (gift-card templates, voucher-coupons).
5. Custom search UI in messages/localmall/customer screens.

Missing consistently: clear (×) button, loading indicator for async search, debounce, consistent height/radius/icon position, accessible label, optional keyboard shortcut hint.

### 2.8 Dropdowns / selects — detailed findings

- 19 files use Radix `Select`; 11 files use native `<select>`:
  `add-new-add`, `deals`, `gift-card/email-design`, `localmall/screens/HomeScreen`, `localmall/screens/PartnershipScreens`, `loyalty/earning`, `loyalty/rules/create`, wizard `Step1BasicInfo`, `Step7ServiceMapping`, `Step8Finalize`, `voucher-coupons`.
- Trigger widths are hard-coded inconsistently (`w-[180px]`, `w-full sm:w-auto md:w-[180px]`).
- Searchable dropdowns are hand-built with `Popover + Command` in at least 5 places.
- `DropdownMenu` is used appropriately for row/action menus, but row action menus are duplicated per table.
- No label/error wrapper for form selects (`SelectField`), so pages manually add `Label` and spacing.

### 2.9 Pagination — detailed findings

- `components/ui/pagination.tsx` provides unstyled primitives; `components/marketplace/Pagination.tsx` wraps it with page-number logic (used by orders + public pages).
- Dashboard duplicates pagination logic inline:
  - `bookings/page.tsx`, `my-bookings/page.tsx`, `coupons/analytics/components/SalesAndRedemptions.tsx`, `gift-card/analytics/components/SalesAndRedemptions.tsx`, `gift-card/analytics/page.tsx`, `vouchers/analytics/components/VoucherTransactionHistory.tsx`, `cashback/components/CashbackHistoryTable.tsx` (custom Previous/Next), `marketing/affiliate-deals/page.tsx`, `history/...`, etc.
- No consistent "Showing X–Y of Z" range text; orders has it, most others don't.
- No page-size selector; mobile handling varies; some instances map all pages (could be many buttons).
- No URL query sync helper for filter/page state.

### 2.10 Other consistency issues affecting the "unified look"

- Page containers: `min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8` vs `bg-slate-50` vs `bg-[#f8f9ff]` vs no wrapper; `container mx-auto` vs `max-w-7xl mx-auto` vs `space-y-6`.
- Page headers: ad-hoc each page; one local `ad-campaign/components/PageHeader.tsx`; some pages no header, some use breadcrumbs, font sizes vary (`text-2xl` vs `text-3xl`, `font-bold` vs `font-black`).
- Cards: radii `rounded-lg`/`rounded-xl`/`rounded-2xl`/`rounded-3xl`/`rounded-[2.5rem]`, shadows `shadow-sm`/`shadow-md`/`shadow-2xl`, borders often missing.
- Status badges: per-page color mappings (`Badge` override classes) and raw colored spans.
- Tabs: raw `<button>` tab bars with active `bg-gray-100` in products/services/orders, plus `Tabs` primitive elsewhere.
- Dark mode: a mix of `dark:` classes only on some pages; inconsistent with mostly-light dashboard.

---

## 3. Target Design Language

### 3.1 Principles

1. **One dashboard look:** light neutral canvas, white cards with subtle border/shadow, orange brand accent, compact readable typography, consistent radii and spacing.
2. **Semantic, not ad-hoc:** pages never hard-code hex/color utilities for standard controls; they pick a variant/size/token.
3. **Responsive by design:** tables know how to become card rows on small screens; modals adapt to mobile; toolbars wrap naturally.
4. **Every state designed:** loading (skeletons), empty, filtered-empty, error, success, disabled, pending.
5. **Accessible by default:** Radix primitives, labels, `aria-*`, focus rings, keyboard support, contrast.
6. **Reusable and typed:** generic component APIs; domain-specific presets kept thin and composable.
7. **Incremental adoption:** shared primitives are opt-in; migrate page by page without rewriting data hooks/business logic.

### 3.2 Design tokens (recommended)

Keep global public-site tokens unchanged. Add a dashboard-scoped theme class on the layout root (`dashboard/layout.tsx` section) so shadcn `Button`, `Select`, `Dialog`, `Badge`, etc. inherit brand tokens automatically inside `/dashboard`:

```css
/* app/globals.css */
.dashboard-theme {
  --primary: #ff6904;                 /* brand orange */
  --primary-foreground: #ffffff;
  --primary-hover: #ea5a00;
  --primary-soft: #fff4ec;

  --surface-page: #f6f6f6;
  --surface-card: #ffffff;
  --surface-muted: #f8fafc;
  --border-subtle: #e8ecf1;
  --border-strong: #d7dee8;

  --text-strong: #0f172a;
  --text-body: #334155;
  --text-muted: #64748b;
  --text-faint: #94a3b8;

  --success: #16a34a;
  --success-soft: #ecfdf3;
  --warning: #d97706;
  --warning-soft: #fff7e6;
  --danger: #dc2626;
  --danger-soft: #fef2f2;
  --info: #2563eb;
  --info-soft: #eff6ff;

  --radius-card: 1rem;                /* 16px */
  --radius-control: 0.625rem;         /* 10px */
  --shadow-card: 0 1px 2px rgb(15 23 42 / 0.04), 0 4px 16px rgb(15 23 42 / 0.04);
}
```

**Visual rules:**

| Element | Rule |
|---|---|
| Page canvas | `--surface-page` (layout owns padding/scroll), content `max-w-7xl mx-auto` inside |
| Card | `bg-white border border-[--border-subtle] rounded-2xl shadow-[--shadow-card]` |
| Page title | `text-2xl sm:text-3xl font-bold tracking-tight text-slate-900` |
| Section title | `text-base sm:text-lg font-semibold text-slate-900` |
| Body / secondary text | `text-sm text-slate-600` / `text-sm text-slate-500` |
| Primary button | Orange brand (`default` variant inherited via `--primary`), `rounded-[10px]`, `font-semibold` |
| Destructive button | Red, semantic `destructive` variant |
| Inputs / selects | Height 40px (`h-10`) default, `rounded-[10px]`, white background, subtle border, orange focus ring |
| Badges | Soft semantic backgrounds (`success-soft`, etc.) with matching text; pill radius; optional status dot |
| Focus ring | `focus-visible:ring-2 ring-[--primary]/30` consistent on all interactive elements |
| Radii | Cards 16px, modals 20px, controls 10px, badges pill |
| Spacing | Page sections `space-y-6`; card padding `p-5 sm:p-6`; table cell `px-4 py-3.5` |
| Icons | Lucide, 16px in buttons/controls, 20px in headers, 24–28px in empty states |
| Dark mode | Lock dashboard to light UI for v1 (tokens ready for future dark); strip half-implemented `dark:` classes during migration |

> **Decision needed:** confirm brand orange (`#ff6904`) as the canonical dashboard primary instead of red/black/blue variants. Recommendation: yes — orange matches the McomMall brand; red is reserved for destructive actions.

### 3.3 Folder structure

```text
apps/McomMall/
├─ components/ui/                  # low-level primitives (shadcn + extensions)
│  ├─ button.tsx                   # extend variants/sizes/loading
│  ├─ dialog.tsx                   # keep Radix primitive
│  ├─ modal.tsx                    # NEW: standard Modal, ConfirmDialog, StatusDialog wrappers
│  ├─ data-table/                  # NEW: DataTable + types + toolbar + skeleton + mobile rows
│  │  ├─ index.tsx
│  │  ├─ types.ts
│  │  ├─ table-toolbar.tsx
│  │  ├─ table-skeleton.tsx
│  │  └─ pagination-bar.tsx
│  ├─ empty-state.tsx              # NEW
│  ├─ search-input.tsx             # NEW
│  ├─ select-field.tsx             # NEW: Radix Select wrapper (label/error/fullWidth)
│  ├─ combobox.tsx                 # NEW: searchable Popover + Command selector
│  ├─ page-header.tsx              # NEW: title/description/breadcrumbs/actions
│  ├─ status-badge.tsx             # NEW: semantic badge presets
│  ├─ tabs.tsx                     # existing primitive (adopt everywhere)
│  └─ ...
├─ components/dashboard/
│  ├─ empty-states.tsx             # NEW: domain presets (NoProducts, NoServices, ...)
│  └─ ...existing dashboard widgets
└─ app/dashboard/**                # pages consume the components only
```

Later (after stabilization), move generic primitives into `packages/ui` and consume from both `McomMall` and `McomMallAdmin` (which currently duplicates the same `components/ui` files).

---

## 4. Component Specifications

### 4.1 `DataTable<T>` — the centerpiece

A generic, column-driven table that works for both client-side (in-memory) and server-side (paginated API) data, with built-in loading/error/empty states, selection, row actions, toolbar, pagination, and a first-class mobile card layout.

**Why custom column API (not TanStack Table initially):** most dashboard tables are simple flat lists with server pagination or client filters; a typed internal column definition avoids a new dependency and gives full control over mobile rendering. The API is intentionally compatible with swapping in `@tanstack/react-table` later if complex column resizing/grouping/virtualization is needed.

**Proposed API:**

```tsx
// components/ui/data-table/types.ts
export type ColumnAlign = 'left' | 'center' | 'right';

export type MobileRole = 'title' | 'subtitle' | 'badge' | 'meta' | 'action' | 'hidden';

export interface DataTableColumn<T> {
  id: string;
  header: React.ReactNode;
  /** Optional header tooltip / sr-only label */
  headerLabel?: string;
  cell: (row: T) => React.ReactNode;
  align?: ColumnAlign;
  width?: string;
  className?: string;
  headerClassName?: string;
  /** Show/hide below a breakpoint for very wide tables */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
  /** How this column maps into the mobile card layout */
  mobile?: { role: MobileRole; label?: string };
  sortable?: boolean;
  sortKey?: string;
}

export interface DataTablePagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string; // "products", "orders"
}

export interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string;
  caption?: string;

  // States
  isLoading?: boolean;
  loadingRows?: number;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  /** Rendered inside the table surface when data is empty (use <EmptyState />) */
  empty?: React.ReactNode;

  // Toolbar (or pass your own JSX)
  toolbar?: React.ReactNode;

  // Selection / bulk actions
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  bulkActions?: React.ReactNode; // shown in a contextual bar when rows selected

  // Row interaction
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => React.ReactNode; // renders trailing action trigger
  rowClassName?: (row: T) => string;

  // Layout
  pagination?: DataTablePagination;
  stickyHeader?: boolean;
  density?: 'comfortable' | 'compact';
  /** Override mobile rendering entirely; otherwise columns' `mobile` roles are used */
  renderMobileRow?: (row: T) => React.ReactNode;
  /** For dense/editor tables: horizontal scroll on mobile instead of cards */
  mobileMode?: 'cards' | 'scroll';
  mobileBreakpoint?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function DataTable<T>(props: DataTableProps<T>): React.ReactElement;
```

**Desktop visual spec:**

- Wrapper surface: `bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden`.
- Optional header slot (title/description/actions) or toolbar above the table inside the same card.
- Table: `w-full text-sm`; header row `bg-slate-50/70 border-b border-slate-200/80`.
- `th`: `px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap`; right/center aligned when `align` set.
- `td`: `px-4 py-3.5 align-middle text-slate-700`; primary column cell gets `font-medium text-slate-900`.
- Row hover: `hover:bg-slate-50/70`; selected: `bg-orange-50/40`; bordered by `border-b border-slate-100` (last row no border).
- Actions column: right-aligned, ghost icon button (`MoreHorizontal`) opening `DropdownMenu`; or inline ghost buttons for 1–2 primary actions.
- Sticky header optional (`sticky top-0 z-10` with backdrop blur) for long scrolling lists.
- Empty state replaces table body content (keeping header visible) with `EmptyState` centered in a padded region; `colSpan` handled internally.
- Loading: `TableSkeleton` renders 5–6 rows with shimmer bars matching column widths (no "Loading..." text).
- Error: inline error block with icon, message, and `Retry` button.

**Responsive/mobile spec:**

- Below `md` (default): render stacked cards (not a squashed table):
  - Each row becomes a card (`p-4 space-y-2`), separated by borders or `space-y-3`.
  - `mobile.role === 'title'` → bold top line (with leading avatar/image if returned).
  - `subtitle` → muted secondary line under title.
  - `badge` → inline chip row.
  - `meta` → 2-column key/value pairs using `mobile.label` (e.g., `Price: £24.00`).
  - `action` → top-right corner.
  - `hidden` → omitted on mobile.
  - Columns without a `mobile` role default sensibly: first column = title, rest = meta.
- Fallback: `renderMobileRow` for complex rows (e.g., product with variants, booking card).
- `mobileMode="scroll"` for dense/editor tables (`VariantManager`, wizard shipping mapping) with `overflow-x-auto` wrapper and sticky first column optional.
- Remove all `<style jsx global>` responsive hacks; no `data-label` CSS pseudo-elements.
- Tables use semantic `<table>/<thead>/<tbody>/<th scope="col">` on desktop; mobile card view is a list with accessible labels.

**Built-in toolbar (`TableToolbar`):**

```tsx
<TableToolbar
  search={<SearchInput value={q} onChange={setQ} placeholder="Search products..." />}
  filters={<>
    <FilterSelect label="Category" ... />
    <FilterSelect label="Status" ... />
  </>}
  actions={<Button>Add product</Button>}
/>
```
- Layout: `flex flex-col gap-3 md:flex-row md:items-center md:justify-between`; search/filters left, actions right; wraps cleanly; on mobile search full-width, buttons full-width or icon-only where appropriate.

**Bulk selection:** when `selectedIds` non-empty, show a contextual bar above the table (`N selected`, bulk actions, `Clear`) instead of disabling a hidden dropdown.

**Pagination:** `DataTable` renders `PaginationBar` in the footer (inside the card, separated by a border) when `pagination` is provided and `total > 0`. Range text computed centrally.

**Example usage (products):**

```tsx
const columns: DataTableColumn<Product>[] = [
  {
    id: 'select',
    header: <Checkbox aria-label="Select all" />,
    cell: (p) => <Checkbox checked={selected.includes(p.id)} onCheckedChange={() => toggle(p.id)} />,
    width: '44px',
    mobile: { role: 'hidden' },
  },
  {
    id: 'product',
    header: 'Product',
    cell: (p) => <ProductCell product={p} />,
    mobile: { role: 'title' },
  },
  {
    id: 'status',
    header: 'Status',
    cell: (p) => <StatusBadge status={p.status} />,
    mobile: { role: 'badge' },
  },
  {
    id: 'price',
    header: 'Price',
    align: 'right',
    cell: (p) => formatPrice(p),
    mobile: { role: 'meta', label: 'Price' },
  },
  {
    id: 'stock',
    header: 'Stock',
    cell: (p) => p.stock,
    hideBelow: 'lg',
    mobile: { role: 'meta', label: 'Stock' },
  },
  {
    id: 'actions',
    header: <span className="sr-only">Actions</span>,
    align: 'right',
    cell: (p) => <ProductRowActions product={p} />,
    mobile: { role: 'action' },
  },
];

<DataTable
  data={filteredProducts}
  columns={columns}
  getRowId={(p) => p.id}
  isLoading={isLoading}
  isError={isError}
  onRetry={refetch}
  empty={
    hasActiveFilters ? (
      <EmptyState variant="filtered" title="No products match your filters" description="Try a different search or clear your filters." action={{ label: 'Clear filters', onClick: resetFilters }} />
    ) : (
      <NoProductsEmpty onCreate={() => router.push('/dashboard/store/products/add-product')} />
    )
  }
  toolbar={<TableToolbar search={...} filters={...} actions={<Button onClick={...}>Add product</Button>} />}
  rowActions={(p) => <ProductMenu product={p} />}
  selectedIds={selected}
  onSelectionChange={setSelected}
  mobileMode="cards"
/>
```

---

### 4.2 `EmptyState`

A single component used for every "nothing here" moment, including inside tables.

```tsx
// components/ui/empty-state.tsx
type EmptyStateVariant = 'default' | 'filtered' | 'error' | 'success';
type EmptyStateSize = 'sm' | 'md' | 'lg';

interface EmptyStateAction {
  label: string;
  onClick?: () => void;
  href?: string;
  icon?: LucideIcon;
  variant?: 'default' | 'outline' | 'ghost' | 'secondary';
  loading?: boolean;
  disabled?: boolean;
}

interface EmptyStateProps {
  icon?: LucideIcon;              // default: Inbox
  title: string;
  description?: string;
  action?: EmptyStateAction;      // primary CTA
  secondaryAction?: EmptyStateAction;
  variant?: EmptyStateVariant;    // controls icon tint/background
  size?: EmptyStateSize;          // sm: compact (table/list), md: default, lg: full page
  className?: string;
  children?: React.ReactNode;
}
```

**Visual spec:**

- Centered column: icon tile (`size-12 sm:size-14 rounded-2xl flex items-center justify-center`), tinted `bg-orange-50 text-orange-600` for default; `bg-slate-100 text-slate-500` for filtered; `bg-red-50 text-red-600` for error; `bg-green-50 text-green-600` for success.
- Title: `text-base sm:text-lg font-semibold text-slate-900`; description: `text-sm text-slate-500 max-w-md text-center`.
- Actions row: `flex flex-col-reverse sm:flex-row gap-2 justify-center mt-4`, primary `Button`, secondary `outline`/`ghost`.
- Sized paddings: `sm` → `py-8 px-4`, `md` → `py-12 px-6`, `lg` → `py-16 sm:py-24 px-6`.
- Works as a standalone card section or placed inside `DataTable`'s empty slot; inside tables it removes duplicate table chrome.
- `filtered` variant defaults icon to `SearchX` and uses neutral tint; pages should distinguish "no data" (with create CTA) from "filters returned nothing" (with clear filters CTA).

**Domain presets (`components/dashboard/empty-states.tsx`):** encapsulate copy/icons/CTAs so pages stay short and consistent:

| Preset | Icon | Title | CTA |
|---|---|---|---|
| `NoProductsEmpty` | `Package` | "No products yet" | "Add your first product" → `/dashboard/store/products/add-product` |
| `NoServicesEmpty` | `CalendarClock` / `Briefcase` | "No services yet" | "Add your first service" → `/dashboard/services/add-service` |
| `NoBookingsEmpty` | `CalendarX` | "No bookings yet" | "View calendar" or "Share your booking link" (context props for filtered status) |
| `NoOrdersEmpty` | `ShoppingBag` | "No orders yet" | "View products" (merchant) / "Browse marketplace" (customer) |
| `NoCouponsEmpty` | `TicketPercent` | "No coupons yet" | "Create coupon" → `/dashboard/coupons/new` |
| `NoVouchersEmpty` | `Ticket` | "No vouchers yet" | "Create voucher" |
| `NoGiftCardsEmpty` | `Gift` | "No gift cards issued yet" | "Create gift card" |
| `NoMembersEmpty` | `Users` | "No loyalty members yet" | "Explore loyalty" |
| `NoOffersEmpty` | `Sparkles` | "No offers yet" | "Create offer" |
| `NoMessagesEmpty` | `MessageSquare` | "No conversations yet" | — |
| `NoReviewsEmpty` | `Star` | "No reviews yet" | — |
| `NoInvoicesEmpty` | `Receipt` | "No invoices match your filters" | "Clear filters" |
| `NoSearchResultsEmpty` | `SearchX` | "No results found" | "Clear search" |
| `NoActivityEmpty` | `Activity` | "No activity yet" | contextual |
| `NoWalletActivityEmpty` | `Wallet` | "No transactions yet" | — |

Filtered variants take precedence over base presets when search/filter state is active (pass `isFiltered` prop or choose in page).

---

### 4.3 Modal system (`Modal`, `ConfirmDialog`, `StatusDialog`)

Wrap the existing Radix primitive (`components/ui/dialog.tsx`) instead of letting pages style it individually.

```tsx
// components/ui/modal.tsx
type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;                    // required for a11y
  description?: string;
  icon?: React.ReactNode;           // optional tinted header icon
  size?: ModalSize;                 // sm=400, md=520, lg=680, xl=840, 2xl=1024
  footer?: React.ReactNode;         // right-aligned buttons (Cancel + primary)
  children: React.ReactNode;
  loading?: boolean;                // footer primary disabled/spinner helper
  className?: string;
  bodyClassName?: string;
  hideClose?: boolean;
  /** Mobile: bottom-sheet style or full-width centered sheet */
  mobileVariant?: 'sheet' | 'centered';
}
```

**Rules / structure:**

- `DialogContent` inside `Modal` owns max-height (`max-h-[90vh] flex flex-col`), rounded corners (`rounded-2xl`), padding (`p-6`), and scrollable body (`overflow-y-auto px-6 py-4`); no page passes width/radius classes.
- Header: title `text-lg font-semibold text-slate-900`, description `text-sm text-slate-500`, consistent top-right close button.
- Footer: `flex flex-col-reverse gap-2 sm:flex-row sm:justify-end border-t pt-4` (when footer provided); destructive actions on the left on desktop (`mr-auto`) optional.
- Sizes replace `DialogContent className="sm:max-w-[...]"` everywhere.
- Mobile: `mobileVariant="sheet"` (recommended) anchors to bottom on `<sm` with `rounded-t-2xl` and drag/close affordance; `centered` for short confirmations. Keep focus trap/Esc/overlay close from Radix; allow `preventCloseOnOutsideClick` for payment flows.
- z-index consistent (`z-[1000]` from existing `DialogOverlay`/`DialogContent`).

`ConfirmDialog` (built on existing `components/ui/alert-dialog.tsx`):

```tsx
<ConfirmDialog
  open={showDelete}
  onOpenChange={setShowDelete}
  title="Delete product?"
  description="This action cannot be undone. This will permanently delete the product."
  confirmLabel="Delete"
  cancelLabel="Cancel"
  variant="destructive" // or "default"
  loading={isDeleting}
  onConfirm={handleDelete}
/>
```
- Replaces inline `AlertDialog` blocks and ad hoc confirmation modals; consistent icon (AlertTriangle for destructive), button order, pending state with spinner.

`StatusDialog` (replaces `SuccessDialog`, `ErrorDialog`, `ProductStatusModal`, `SuccessCampaignDialog`, `SuccessDialog`/`UpdateSuccessDialog` in products, etc.):

```tsx
<StatusDialog
  open={open}
  onOpenChange={setOpen}
  variant="success" // "success" | "error" | "info"
  title="Product published"
  description="Your product is now live on the marketplace."
  primaryAction={{ label: 'View product', onClick: ... }}
  secondaryAction={{ label: 'Back to dashboard', onClick: ... }}
/>
```

Bespoke overlays to migrate: `ProductStatusModal`, `ReloadModal` (payment content can stay custom inside `Modal`), `loyalty/offers/new` overlay, `CampaignTimer` overlay. Customer overlays (`DiscoverLocal`, `RewardsView`, `EventsView`, `DiscoverFilterPanel`, `MobileDashboardHub`) migrate in Phase 6 (some should use `Sheet` instead of `Modal`).

---

### 4.4 `Button` extensions

Update `components/ui/button.tsx` rather than creating another component:

- **Variants:** `default` (brand primary via token), `secondary`, `outline`, `ghost`, `destructive`, `success`, `warning`, `link`.
- **Sizes:** `xs` (`h-7 px-2.5 text-xs`), `sm`, `default` (`h-10`? keep `h-9`/`h-10` per density decision — recommend `h-10` for dashboard primary controls), `lg` (`h-11`), `icon`, `icon-sm`. Keep `asChild` for `Link` buttons.
- **Props:** `loading?: boolean` (renders `Loader2` spinner + `aria-busy`, disables button, preserves content width), `fullWidth?: boolean` optional.
- **Radius:** dashboard-scoped rounded control (10px) via component class, not per-page overrides.
- **Usage rules:**
  - Never pass color utilities (`bg-red-600`, `bg-orange-600`, gradients) to `Button`; pick a variant.
  - Primary CTA per screen = one `default` button; secondary = `outline`/`ghost`.
  - Destructive actions = `destructive` (or `ConfirmDialog` confirm button).
  - Use `asChild` + `<Link>` for navigation CTAs.
  - Replace ad hoc raw `<button>` with `Button variant="ghost" size="icon"` for icon actions, `Tabs`/`Button variant="ghost"` for tab strips.
- **Migration hotspots:** products/services "Add new product/service" (currently red), orders "Export" (orange), coupons "Create coupon" (raw button orange), vouchers/coupons purple gradient buttons, marketing gradient buttons, dashboard CTA banners.
- **Icon-only buttons** must have `aria-label`.

---

### 4.5 `SearchInput` and table toolbars

```tsx
// components/ui/search-input.tsx
interface SearchInputProps extends Omit<React.ComponentProps<'input'>, 'onChange' | 'value'> {
  value: string;
  onChange?: (value: string) => void;
  onDebouncedChange?: (value: string) => void;
  debounceMs?: number;              // default 300
  isLoading?: boolean;
  size?: 'sm' | 'md';               // h-9 / h-10
  shortcutHint?: string;            // e.g. "/" or "⌘K" visual hint
  containerClassName?: string;
  onClear?: () => void;
}
```

- Markup: relative wrapper, `Search` icon left (`pointer-events-none`), `Input` with `pl-9 pr-9`, clear `X` button when `value` non-empty, optional spinner replacing icon while loading.
- Debounced mode for API-backed searches; controlled mode for client filters.
- Accessible `aria-label` (default "Search") and placeholder conventions: "Search products...", "Search orders by ID or customer...", "Search invoices...".
- Replaces: Input+Search button pairs, raw relative input/icon blocks, inline search variants in members, invoices, loyalty customer/earning, marketing, messages, support tickets, voucher-coupons, gift-card templates.
- Searchable entity pickers keep using `Combobox` (below), not `SearchInput`.

`TableToolbar` (part of DataTable module) standardizes layout for search + filters + primary action + bulk actions, used above tables and on card-grid pages (bookings etc.).

---

### 4.6 Dropdowns / selects

1. **`SelectField` (form + filter use, built on existing Radix Select):**

```tsx
interface SelectFieldProps {
  label?: string;
  error?: string;
  hint?: string;
  placeholder?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
  size?: 'sm' | 'md';        // trigger h-9 / h-10
  fullWidth?: boolean;       // default true in forms; filter variant default w-44
  disabled?: boolean;
  className?: string;
  id?: string;
}
```

- Standard trigger: `h-10 rounded-[10px] bg-white border-slate-200 px-3`, chevron right, focus ring token.
- Error state: red border + message below; label above with `text-sm font-medium`.
- `FilterSelect` variant (no label, optional icon, compact width) for toolbars.

2. **`Combobox` (searchable select, built on `Popover` + `Command`):**

```tsx
interface ComboboxProps<T> {
  options: { value: string; label: string; description?: string; icon?: React.ReactNode }[];
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}
```
- Replaces hand-built Command pickers in ad-campaign filters, loyalty earning/offers, variants, partnership wizard.
- Uses `EmptyState`/compact empty text inside command list (`size="sm"`).

3. **Migration rule:** all 11 native `<select>` occurrences → `SelectField` (except if inside a third-party widget). `DropdownMenu` remains for action menus; row action menus standardized via `DataTable.rowActions` + a `RowActionsMenu` helper (Edit/View/Duplicate/Promote/Delete with consistent icons, separators, destructive red item last).

---

### 4.7 `PaginationBar`

```tsx
// components/ui/data-table/pagination-bar.tsx
interface PaginationBarProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];       // default [10, 20, 50]
  itemLabel?: string;               // "orders"
  className?: string;
}
```

- Uses existing `components/ui/pagination.tsx` primitives under the hood.
- Layout: left = `Showing 1–10 of 42 orders`, right = page size selector (optional) + page buttons with first/last + ellipsis (windowed, never maps hundreds of pages), `Previous`/`Next`.
- Mobile: compact `Page 2 of 5` + prev/next icon buttons; hides page-size selector or moves to filter menu.
- Accessibility: `aria-current="page"`, disabled buttons use `disabled` not `pointer-events-none` only; loading state preserves height.
- URL sync helper (optional hook): `useTableQueryState` to persist `page`, `search`, `status` in search params for shareable/back-button friendly lists (bookings status tabs already use query params).
- Migrate all inline pagination implementations and consider upgrading `components/marketplace/Pagination.tsx` to re-export the same logic later for public pages.

---

### 4.8 Supporting components (to complete the unified feel)

| Component | Purpose |
|---|---|
| `PageHeader` | Title, description, optional breadcrumbs, right-side actions; used on every dashboard page. Replaces local `ad-campaign/components/PageHeader.tsx` and ad hoc `<header>` blocks. |
| `PageShell` (optional) | Consistent content width/spacing (`max-w-7xl mx-auto space-y-6`); layout already handles outer padding/background. Remove per-page `min-h-screen`/duplicate `bg-*` wrappers. |
| `StatusBadge` | Semantic tone presets: `neutral`, `success`, `warning`, `danger`, `info`, `brand`, optional dot/icon; replaces per-page badge color maps (orders, campaigns, vouchers, coupons, bookings, invoices, etc.). |
| `TableSkeleton` | Shimmer rows matching columns (used by DataTable loading). |
| `Tabs` standardization | Use `components/ui/tabs.tsx` for product/service/order/loyalty status tabs instead of raw button strips; add count badge support variant. |
| `Card` conventions | Standard card radius/padding via shared classes/tokens; avoid `rounded-[2.5rem]` one-offs. |
| `FormField` wrapper | Label + error + hint + required marker consistency if form sweep expands (optional Phase 5). |
| `CopyButton` / `EmptyCard`? | Only if repeated; keep scope tight. |

---

## 5. Phased Migration Plan

### Phase 0 — Foundations (≈1 day)

1. Add dashboard theme token scope in `app/globals.css` and apply `dashboard-theme` class on the dashboard layout root (`app/dashboard/layout.tsx`).
2. Normalize layout padding/surface ownership (layout owns page background/scroll/padding; remove duplicate page-level wrappers during migrations).
3. Add `Dashboard` primitives folder scaffolding + optional dev-only UI showcase route (e.g., `/dashboard/_ui-kit` guarded/dev only) or Playwright visual test page to verify components in all states.
4. Extend `Button` (`loading`, variants, sizes) and add `StatusBadge`, `PageHeader`.

**Exit criteria:** tokens available inside dashboard, public pages unchanged, Button API documented.

### Phase 1 — Shared UI primitives (≈2–3 days)

1. `EmptyState` + domain presets (`components/dashboard/empty-states.tsx`).
2. `SearchInput` + `TableToolbar`.
3. `SelectField` + `Combobox` + `RowActionsMenu`.
4. `Modal`, `ConfirmDialog`, `StatusDialog` wrappers.
5. `PaginationBar` (using ui/pagination primitives).

**Exit criteria:** components exported, typed, with usage examples and a showcase; no page migrations required yet.

### Phase 2 — DataTable core (≈2–3 days)

1. Implement `DataTable<T>` with desktop table, mobile card layout, `renderMobileRow`, `mobileMode="scroll"`, skeleton/error/empty, selection + bulk bar, toolbar slot, pagination footer, sticky header option, density.
2. Add `TableSkeleton`.
3. Add Playwright/visual smoke coverage for desktop + mobile states (loading, empty, filtered empty, error, populated, selected).
4. Package a simple usage guide in the plan/repo (props table + example).

**Exit criteria:** DataTable demo passes responsive/a11y check; no existing page changed yet.

### Phase 3 — Pilot migrations (≈3–4 days)

Highest-impact pages, fix known bugs, validate the API:

1. **`/dashboard/store/products`**: replace shadcn table + remove `<style jsx global>` mobile hack; DataTable with selection/bulk; EmptyState (no products vs filtered); SearchInput; SelectField filters; row actions menu; ConfirmDialog for delete; Modal for Promote; status badges; skeleton; button variants.
2. **`/dashboard/services`**: same pattern; fixes the missing responsive CSS bug (shared class previously defined only on products page).
3. **`/dashboard/store/orders`**: DataTable with merchant/customer-aware columns, selection/bulk, status tabs via `Tabs` (keep existing disabled-notice behavior unless separately scoped), SearchInput, PaginationBar (server mode), Order details `Modal`; remove injected responsive CSS.
4. **`/dashboard/bookings`**: keep card grid (domain-specific) but standardize `PageHeader`, filters toolbar, `EmptyState` (all/status-filtered), `PaginationBar`, BookingDetails `Modal`, bulk actions, export button variant. Check `bookings/calendar-view` shared header/empty state.
5. **`/dashboard/coupons` + `coupons/products` + `coupons/sold`**: EmptyState presets, raw table → DataTable, ConfirmDialog, Button variants, Modal forms where applicable.

**Exit criteria:** pilot pages visually consistent on 375/768/1024/1440 widths; zero `bg-red-600`/`bg-orange-600` button overrides on these pages; no custom fixed-overlay modals; no horizontal overflow; Playwright smoke screenshots approved; products/services/orders tested for both empty and populated accounts.

### Phase 4 — Roll out tables, empty states, pagination across remaining business pages (≈5–7 days, split into PRs)

Domain batches (each PR: table → DataTable, empties → EmptyState, pagination → PaginationBar, search → SearchInput, selects → SelectField/Combobox, confirms → ConfirmDialog):

| Batch | Files/routes | Specific work |
|---|---|---|
| 4A — Vouchers & Coupons analytics | `/dashboard/vouchers`, `/vouchers/products`, `/vouchers/sold`, `/vouchers/analytics`, `/vouchers/[id]/analytics`, `/voucher-coupons`, `/coupons-vouchers`, coupon/gift-card analytics `SalesAndRedemptions` | Raw tables → DataTable; inline pagination → PaginationBar; empty states; AlertDialogs → ConfirmDialog; status badges |
| 4B — Gift cards | `/dashboard/gift-card`, `/gift-card/analytics`, `/templates`, `/assets`, `/check-balance` | Raw tables → DataTable; custom simple pagination → PaginationBar; EmptyState; dialogs → Modal/ConfirmDialog; SearchInput |
| 4C — Loyalty | `/dashboard/loyalty`, `/loyalty/earning`, `/loyalty/members`, `/loyalty/customer`, `/loyalty/offers`, `/loyalty/time-bonus`, `/loyalty/rules`, `/loyalty/points` | Raw tables in members (2) + offers manager → DataTable; native selects → SelectField; Command pickers → Combobox; empty states; search inputs → SearchInput; modals/confirms |
| 4D — Finance | `/dashboard/cashback` (`CashbackHistoryTable`, `TerminalCashback`, `GeneralCashback`), `/dashboard/wallet` (`Withdraw`, `FundWallet`, `WalletSummary`), `/dashboard/settings/invoices`, `/settings/billing`, `/dashboard/subscription` | Raw tables + custom pagination + styled-jsx hack → DataTable/PaginationBar; plain-text empties → EmptyState; dialogs → Modal; SearchInput; status badges |
| 4E — Deals, Campaigns, Marketing | `/dashboard/deals`, `/deals/create`, `/ad-campaign` (`CampaignsTable`, `CampaignFilters`, local `PageHeader`), `/add-campaign`, `/add-new-add`, `/promotions`, `/marketing/**` | `CampaignsTable` states → DataTable; filters → Select/Combobox; native selects → SelectField; Save/empty states; search inputs; ContributeModal → Modal; gradient/color buttons → Button; shared PageHeader |
| 4F — Support & account screens | `/dashboard/support-tickets`, `/dashboard/messages`, `/dashboard/settings/**`, `/dashboard/my-profile`, `/dashboard/my-business`, `/dashboard/access-passes`, `/dashboard/my-subscription` | PageHeader/Card/EmptyState/Modal/SearchInput/Button consistency; AddressFormDialog etc. → Modal; confirms |

Also clean up `app/dashboard/component/Tables.tsx` legacy pseudo-tables (delete or refactor to new DataTable/EmptyState if still imported) and verify no unused imports.

**Exit criteria:** all business data tables use `DataTable` (documented exceptions only for complex editors like `VariantManager`, which may use `mobileMode="scroll"`); every collection has an EmptyState; all pagination uses `PaginationBar`; no raw `<table>` in business listings (wizard embedding tables migrated in Phase 5 or converted to DataTable/scroll variant).

### Phase 5 — Remaining modal/button/search/select sweep + forms/wizards (≈3–5 days)

1. **Product/service creation & edit flows** (`store/products/add-product`, `edit/[id]`, `components/wizard/**`, `services/add-service`, `services/edit/[id]`, `VariantManager`, `SizeGuideBuilder`):
   - `ProductStatusModal` → `StatusDialog`; `ReloadModal` → `Modal`; `loyalty/offers/new` overlay → `Modal`; `CampaignTimer` overlay → `Modal`/`ConfirmDialog`.
   - All wizard DialogContent className overrides → `Modal size=...`.
   - Native selects → `SelectField`; buttons → variants + loading; embedded tables → DataTable with `mobileMode="scroll"` (or compact DataTable).
2. **Global control sweep:** run grep checks and fix remaining raw `<select>`, raw search inputs, inline AlertDialogs, `fixed inset-0` business modals, `bg-{red|orange|...}-600` button overrides, duplicated `min-h-screen bg-*` page wrappers.
3. **Cleanup:** remove obsolete `style jsx global` blocks, unused legacy components, dead CSS classes (`mobile-table-card`, `responsive-table`, `responsive-cell`), duplicate success/error dialogs.
4. **Docs:** add a short component usage doc (`docs/dashboard-ui-components.md` or README section) with examples and do/don't rules.

**Exit criteria:** grep-based guardrails pass across business dashboard:
- `rg "<table" app/dashboard` → only approved editor exceptions (or zero).
- `rg "fixed inset-0" app/dashboard` → only layout/customer-role Phase 6 files.
- `rg "<select" app/dashboard` → only approved non-business widgets.
- No `DialogContent className="...max-w... rounded-[2.5rem]..."` one-offs in business pages.
- No hard-coded primary button colors.

### Phase 6 — Customer-role dashboard & Admin follow-up (optional, separately estimated)

- Customer pages: `DiscoverLocal` (7 overlays), `RewardsView` (4 overlays), `EventsView`, `DiscoverFilterPanel`, `MobileDashboardHub`, `wishlist` empty state, `history/**` tables/empties, `my-bookings` pagination, `localmall` screens (native selects, search inputs, empty states). Adopt `EmptyState`, `Modal`/`Sheet`, `SearchInput`, `SelectField`, `PaginationBar`, buttons — respecting their distinct visual tone while sharing behavior/accessibility.
- Admin app: its `components/ui` is a copy of McomMall's (e.g. identical `button.tsx`); after dashboard stabilizes, extract shared components into `packages/ui` (or sync via generator) and adopt DataTable/EmptyState across admin tables. Not blocking this plan.

---

## 6. Per-Page Migration Matrix (business dashboard)

| Route / file | Tables | Empty state | Modals | Search / Selects | Pagination | Priority |
|---|---|---|---|---|---|---|
| `store/products/page.tsx` | ui/table + styled-jsx hack + inline states | row text → presets + filtered | Promote modal, AlertDialog, Success/Update dialogs | Input+Search button, Selects | none (client list) | **P0 pilot** |
| `services/page.tsx` | ui/table + broken shared hack | row text → presets + filtered | Promote/SpareCapacity modals, AlertDialog | Input+Search button | none | **P0 pilot** |
| `store/orders/page.tsx` | ui/table + second styled-jsx hack | row text → preset | Order details Dialog | raw input+icon, Selects, raw status buttons | marketplace Pagination (server) | **P0 pilot** |
| `bookings/page.tsx` | card grid (not table) | plain text → preset (status-aware) | BookingDetailsModal | filters dropdown | inline ui/pagination + duplicate logic | **P0 pilot** |
| `bookings/calendar-view/**` | calendar | custom | BookingDetailsDialog | filters | n/a | P1 |
| `coupons/page.tsx` | cards | custom → preset | AlertDialog | brand button | n/a | **P0 pilot** |
| `coupons/products/page.tsx` | cards | custom → preset | AlertDialog | — | n/a | P1 |
| `coupons/sold/page.tsx` | raw table | custom icon block → preset | — | — | n/a | P1 |
| `coupons/analytics/**` | ui/table | custom row text | — | date filters | inline duplicate | P1 |
| `vouchers/page.tsx` | cards | custom → preset | — | — | n/a | P1 |
| `vouchers/products/page.tsx` | cards | plain text → preset | AlertDialog | — | n/a | P1 |
| `vouchers/sold/page.tsx` | raw table | plain text → preset | — | — | n/a | P1 |
| `vouchers/analytics/**`, `vouchers/[id]/analytics` | ui/table + raw table | custom | — | Select filters? | inline duplicate | P1 |
| `voucher-coupons`, `coupons-vouchers` | ui/table | custom text | Dialog | raw body select | none/pagination? | P1 |
| `deals/page.tsx`, `deals/create` | cards (raw markup) | custom → preset | ContributeModal (Dialog) | native select → SelectField, raw search | n/a | P1 |
| `gift-card/page.tsx` | raw table | plain text → preset | — | — | n/a | P1 |
| `gift-card/analytics/**` | ui/table + raw | custom | AdjustBalanceDialog | filters | inline duplicate | P1 |
| `gift-card/templates/**`, `assets/**`, `email-design`, `settings` | cards/lists | custom/empty | AlertDialogs/Dialog | native selects, Input | n/a | P2 |
| `loyalty/members/page.tsx` | 2 raw tables | custom icon + plain text | — | raw input+icon → SearchInput | none | P1 |
| `loyalty/page.tsx`, `customer`, `time-bonus` | cards/tables | plain text → preset | — | SearchInput (customer) | n/a | P1 |
| `loyalty/earning/page.tsx` | lists | plain text → preset | — | native selects + Command pickers → SelectField/Combobox | n/a | P1 |
| `loyalty/offers/**` | ui/table (manager) | custom | AlertDialog, custom overlay in offers/new | native select in rules? → SelectField, Command pickers | none | P1 |
| `loyalty/rules/create`, `points/allocate` | forms | n/a | — | native select, SearchInput | n/a | P2 |
| `ad-campaign/**` | ui/table (CampaignsTable) | row text → preset | filters/dialogs | Command pickers, raw Select | none | P1 |
| `add-campaign/**`, `add-new-add` | placement cards | custom | SuccessCampaignDialog → StatusDialog | native select, Input | n/a | P2 |
| `promotions/page.tsx` | cards | custom → preset | — | — | n/a | P1 |
| `marketing/my-partners`, `partnership-requests`, `partnerships`, `affiliate-deals` | card grids/tabs | multiple custom → presets | Dialog | SearchInput, raw search, Combobox | inline (affiliate deals) | P1 |
| `cashback/**` | raw tables ×2 | 3 custom variants → presets | CampaignTimer overlay → Modal | Filter button no-op | custom Prev/Next → PaginationBar | P1 |
| `wallet/page.tsx` + `Withdraw`/`FundWallet`/`WalletSummary` | raw table + styled-jsx hack | plain text + custom → presets | FundWallet Dialog | — | none | P1 |
| `settings/invoices/page.tsx` | raw table | plain text → filtered preset | — | raw input+icon → SearchInput | filters only | P1 |
| `settings/billing/page.tsx`, `subscription`, `my-subscription` | raw/ui tables | custom | — | — | n/a | P1 |
| `support-tickets/page.tsx`, `messages/page.tsx` | message lists | custom → presets | Dialog (new ticket) | raw Input → SearchInput | n/a | P1/P2 |
| `my-profile/**`, `my-business`, `access-passes`, `settings/**` | cards/forms | custom/plain | AddressFormDialog, dialogs | native/inputs | n/a | P2 |
| `store/products/add-product`, `edit/[id]`, `services/add-service`, `services/edit/[id]`, `wizard/**`, `VariantManager`, `SizeGuideBuilder` | embedded tables | some | ProductStatusModal, wizards dialogs | native selects, Command pickers | n/a | P2 (after primitives) |
| `product/[id]`, `ServicePlusModal` | cards | — | Dialog | — | n/a | P2 |

---

## 7. Testing, QA & Guardrails

### Responsive QA matrix

Check pilot and migrated pages at:
- **375×812** (mobile), **768×1024** (tablet), **1024×768** (small desktop), **1440×900** (desktop).
- No horizontal page overflow; tables either card-stack or scroll inside their own container; toolbars wrap; modals fit within viewport and scroll internally; sticky table headers don't cover content.

### State matrix (every table/collection page)

Populated, loading (skeleton), empty (true zero), filtered empty (search/filter), error + retry (where data can fail), selected rows + bulk bar, long content/truncation, many pages (pagination window/ellipsis), mobile.

### Accessibility checklist

- All icon-only buttons have `aria-label`.
- Dialogs have `DialogTitle` (required) and description; focus trap, Esc/overlay close, return focus to trigger; modal scroll locking.
- Tables use semantic markup with `<th scope="col">`; sortable headers use buttons + `aria-sort`.
- Checkboxes have associated labels or `aria-label`; bulk selection exposes indeterminate state.
- Form fields (`SelectField`, inputs) have labels/errors connected via `id`/`aria-describedby`.
- Focus-visible rings visible on all variants and tokens.
- Color contrast checked for muted text/badges (WCAG AA).

### Automated checks

- Existing Playwright setup (minimal tests) — add a small suite for the pilot pages + a component showcase page if added:
  - screenshots at mobile/desktop for products, services, orders, bookings, coupons;
  - smoke test table empty state, filtered empty state, modal open/close, search filter, pagination next/prev;
  - accessibility basics (dialog role/name, buttons accessible names).
- Optional lightweight guard script/grep in CI (Phase 5):
  - disallow new raw `<table>` under business routes (allowlist editor files if needed);
  - disallow `fixed inset-0` overlays in business dashboard;
  - disallow `DialogContent` width/radius utility one-offs outside `components/ui/modal.tsx`;
  - disallow hard-coded primary button backgrounds in dashboard pages.
- TypeScript strictness for generic DataTable props; build passes (`pnpm --filter @mcommall/dashboard build` or repo build).

### Definition of done for component PRs

- Component has typed public API, exported from clear path, used in at least one real page (or showcase), has all states implemented and keyboard/a11y verified; no console warnings (Radix missing title/description warnings).
- No visual regressions on unrelated public pages (tokens scoped to dashboard).

---

## 8. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Large surface area (93 routes) → inconsistent partial migration | Strict phases; primitives first; pilot pages prove API; domain batches small PRs; maintain migration checklist; guardrails at end |
| Data-fetching differences (server paginated vs client-filtered; merchant vs customer roles) | DataTable supports both modes; columns/config adapt per role; don't rewrite query hooks in same PR |
| Changing global design tokens breaks public pages | Scope tokens under `.dashboard-theme`; public styles untouched |
| Layout double padding / scroll conflicts when removing page wrappers | Normalize in Phase 0–3 pilot only; check layout `overflow-y-auto` ownership; QA all breakpoints |
| Existing mobile tables have subtle behaviors (row clicks, selection, fixed footers) | DataTable API covers selection/row actions/table `mobileMode`; test real workflows on mobile before removing old code |
| Radix Select/Combobox inside forms with react-hook-form | `SelectField` supports controlled `value`/`onValueChange`; pass-through `name`/ref where needed; test form submissions |
| Bulk `className` deletions may remove intentional styling | Migrate page-by-page, not codemod-only; visually diff with Playwright screenshots |
| Dark mode classes half-present | Decide light-only dashboard for v1; use tokens; strip conflicting `dark:` classes during touched pages |
| Duplicate components in Admin drift further | Note shared package follow-up after stabilization; don't block dashboard work |
| Payment flows in modals (`ReloadModal`, `ContributeModal`) sensitive to lifecycle/reset state | Wrap content in standard `Modal` without changing form/payment state logic; test flows |
| Time estimates optimistic | Track per batch; DataTable/EmptyState first unlock parallel work across domains |

---

## 9. Decisions Needed Before Implementation

1. **Primary accent color:** Confirm orange brand (`#ff6904`) as the dashboard primary (default button, active tabs, focus ring, selected rows) with red reserved for destructive actions. Current pages mix red, orange, blue, gradients. **Recommended: orange brand.**

2. **Mobile table strategy:** Use card-stacked rows for standard listings (products, orders, coupons, etc.) and horizontal scroll for dense/editor tables (`VariantManager`, wizard mapping) via `mobileMode`. **Recommended: cards by default, opt-in scroll.**

3. **Mobile modal behavior:** Bottom-sheet style (`mobileVariant="sheet"`) for forms/details, centered dialog for short confirms. **Recommended: sheet default.**

4. **Scope of customer-facing `/dashboard` pages:** Include in this rollout or defer to Phase 6 after business pages? **Recommended: defer to Phase 6, share tokens/primitives.**

5. **Dark mode:** Lock dashboard to light theme for v1 (remove incidental `dark:` classes during migration) or maintain both? **Recommended: light-first, tokens ready for later.**

6. **Shared UI package timing:** Build in `apps/McomMall/components/ui` now and extract `packages/ui` for admin later, or create package immediately? **Recommended: build locally first, extract after pilot stabilization.**

7. **Empty-state illustrations:** Use tinted icon tiles (Lucide) for consistency and speed, or commission custom illustrations later? **Recommended: icon tiles now; illustrations optional future enhancement.**

---

## 10. Suggested First Implementation PR (after approval)

**PR 1 — Foundations + primitives (no page changes yet, or minimal showcase):**
- Add `.dashboard-theme` tokens in `app/globals.css` and class on dashboard layout root.
- Extend `components/ui/button.tsx` (loading, sizes, semantic variants, brand default in dashboard).
- Add `components/ui/empty-state.tsx` + presets in `components/dashboard/empty-states.tsx`.
- Add `components/ui/modal.tsx` (`Modal`, `ConfirmDialog`, `StatusDialog`), `search-input.tsx`, `select-field.tsx`, `combobox.tsx`, `page-header.tsx`, `status-badge.tsx`.
- Add `components/ui/data-table/` (DataTable, TableToolbar, TableSkeleton, PaginationBar) with a temporary showcase route guarded to development (or a small Playwright test page).
- Add responsive/visual smoke test for the showcase.

**PR 2 — Pilot pages:** products, services, orders, bookings, coupons (see Phase 3).

**PR 3+ — Domain batches:** remaining tables/empty states/modals/controls per Phase 4–5.

With approvals on the decisions in Section 9, this can move from plan to implementation starting with PR 1.
