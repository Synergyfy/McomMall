export type Surface = 'customer' | 'business';
export type EntityType = 'section' | 'page';

export const SURFACES: readonly Surface[] = ['customer', 'business'];
export const ENTITY_TYPES: readonly EntityType[] = ['section', 'page'];

export type NavIcon =
  | 'dashboard'
  | 'calendar'
  | 'message'
  | 'heart'
  | 'life-buoy'
  | 'store'
  | 'map-pin'
  | 'megaphone'
  | 'package'
  | 'plus'
  | 'shopping-bag'
  | 'briefcase'
  | 'book-open'
  | 'badge-percent'
  | 'gift'
  | 'coins'
  | 'ticket'
  | 'history'
  | 'credit-card'
  | 'user'
  | 'wallet'
  | 'compass'
  | 'star'
  | 'interest'
  | 'sparkles';

export interface PageViewDef {
  label: string;
  href: string;
}

export interface PageDef {
  /** Stable semantic key. Never reuse a key for a different page. */
  key: string;
  label: string;
  icon: NavIcon;
  href: string;
  /** Pathname patterns owned by this page node. Query strings are not access rules. */
  routes: string[];
  /** Submenu entries that are views of this same page (query-string variants). */
  views?: PageViewDef[];
  /** Submenu pages with their own pathname and gate. */
  children?: PageDef[];
  /** Always available; cannot be disabled. */
  core?: boolean;
  /** Gateable route/page that is not rendered in navigation (orphan/internal pages). */
  hiddenInNav?: boolean;
}

export interface SectionDef {
  key: string;
  label: string;
  icon: NavIcon;
  pages: PageDef[];
}

export interface SurfaceCatalog {
  sections: SectionDef[];
}

export interface Catalog {
  surfaces: Record<Surface, SurfaceCatalog>;
}

/** Raw persisted flag. Missing state means enabled. */
export interface AccessState {
  surface: Surface;
  type: EntityType;
  key: string;
  enabled: boolean;
}

export interface AccessChange {
  surface: Surface;
  type: EntityType;
  key: string;
  enabled: boolean;
}

export interface AccessSnapshot {
  surface: Surface;
  version: number;
  catalogVersion: string;
  states: AccessState[];
}

export interface AdminAccessSnapshot {
  version: number;
  catalogVersion: string;
  updatedAt: string | null;
  updatedBy: { id: string; name: string | null; email: string | null } | null;
  states: AccessState[];
}

export interface HiddenCause {
  type: EntityType;
  key: string;
  label: string;
}

export type DeniedReason =
  | 'SECTION_DISABLED'
  | 'ANCESTOR_DISABLED'
  | 'PAGE_DISABLED'
  | 'NOT_FOUND';

export interface PageDecision {
  allowed: boolean;
  pageKey: string;
  sectionKey: string | null;
  reason?: DeniedReason;
  hiddenBy: HiddenCause[];
}

export interface RouteResolution {
  sectionKey: string;
  pageKey: string;
  ancestorKeys: string[];
}

export interface VisiblePage {
  key: string;
  label: string;
  icon: NavIcon;
  href: string;
  views: PageViewDef[];
  children: VisiblePage[];
  /** Effective access for the current audience. Disabled pages stay in the nav and lead to the denied screen. */
  allowed: boolean;
}

export interface VisibleSection {
  key: string;
  label: string;
  icon: NavIcon;
  pages: VisiblePage[];
  /** Effective section gate. Disabled sections stay in the nav with their pages marked disallowed. */
  allowed: boolean;
}

export interface ImpactPageRef {
  surface: Surface;
  key: string;
  label: string;
  sectionKey: string;
  sectionLabel: string;
  /** True when the hide is inherited from a section/parent, not this page's own flag. */
  inherited: boolean;
}

export interface SurfaceImpact {
  surface: Surface;
  newlyHidden: ImpactPageRef[];
  newlyAvailable: ImpactPageRef[];
}

export interface ImpactResult {
  surfaces: Record<Surface, SurfaceImpact>;
  rawChanges: AccessChange[];
  hasVisibleChange: boolean;
}

export interface ValidationIssue {
  index: number;
  code:
    | 'UNKNOWN_SURFACE'
    | 'UNKNOWN_ENTITY_TYPE'
    | 'UNKNOWN_ACCESS_KEY'
    | 'SURFACE_MISMATCH'
    | 'CORE_ITEM_LOCKED'
    | 'SECTION_NOT_GATEABLE';
  message: string;
}

export const ACCESS_ERROR_CODES = {
  PAGE_DISABLED: 'DASHBOARD_PAGE_DISABLED',
  CONFLICT: 'DASHBOARD_ACCESS_CONFLICT',
  UNAVAILABLE: 'DASHBOARD_ACCESS_UNAVAILABLE',
  VALIDATION: 'DASHBOARD_ACCESS_INVALID',
} as const;
