import { getCatalogIndex } from './catalog-index';
import {
  DASHBOARD_CATALOG,
} from './catalog';
import type {
  AccessChange,
  AccessState,
  Catalog,
  DeniedReason,
  EntityType,
  HiddenCause,
  PageDecision,
  PageDef,
  Surface,
  ValidationIssue,
  VisiblePage,
  VisibleSection,
} from './types';
import { ENTITY_TYPES, SURFACES } from './types';

export type StateLookup = Map<string, boolean>;

export function stateRowId(
  surface: Surface,
  type: EntityType,
  key: string,
): string {
  return `${surface}:${type}:${key}`;
}

export function createStateLookup(states: readonly AccessState[]): StateLookup {
  const lookup: StateLookup = new Map();
  for (const state of states) {
    lookup.set(stateRowId(state.surface, state.type, state.key), state.enabled);
  }
  return lookup;
}

export function getRawEnabled(
  lookup: StateLookup,
  surface: Surface,
  type: EntityType,
  key: string,
): boolean {
  return lookup.get(stateRowId(surface, type, key)) ?? true;
}

export function surfaceForRole(role: string | null | undefined): Surface | null {
  const normalized = String(role ?? '').trim().toLowerCase();
  if (normalized === 'owner') return 'business';
  if (normalized === 'customer') return 'customer';
  return null;
}

export function getPageDecision(
  surface: Surface,
  statesOrLookup: readonly AccessState[] | StateLookup,
  pageKey: string,
  catalog: Catalog = DASHBOARD_CATALOG,
): PageDecision {
  const lookup = Array.isArray(statesOrLookup)
    ? createStateLookup(statesOrLookup)
    : (statesOrLookup as StateLookup);
  const flat = getCatalogIndex(catalog).pages[surface].get(pageKey);
  if (!flat) {
    return {
      allowed: false,
      pageKey,
      sectionKey: null,
      reason: 'NOT_FOUND',
      hiddenBy: [],
    };
  }

  if (flat.page.core) {
    return {
      allowed: true,
      pageKey,
      sectionKey: flat.sectionKey,
      hiddenBy: [],
    };
  }

  const hiddenBy: HiddenCause[] = [];
  if (
    flat.sectionGateable &&
    !getRawEnabled(lookup, surface, 'section', flat.sectionKey)
  ) {
    hiddenBy.push({
      type: 'section',
      key: flat.sectionKey,
      label: flat.section.label,
    });
  }

  const index = getCatalogIndex(catalog);
  for (const ancestorKey of flat.ancestorKeys) {
    const ancestor = index.pages[surface].get(ancestorKey);
    if (!ancestor || !ancestor.gateable) continue;
    if (!getRawEnabled(lookup, surface, 'page', ancestorKey)) {
      hiddenBy.push({
        type: 'page',
        key: ancestorKey,
        label: ancestor.page.label,
      });
    }
  }

  if (flat.gateable && !getRawEnabled(lookup, surface, 'page', pageKey)) {
    hiddenBy.push({ type: 'page', key: pageKey, label: flat.page.label });
  }

  if (hiddenBy.length === 0) {
    return {
      allowed: true,
      pageKey,
      sectionKey: flat.sectionKey,
      hiddenBy: [],
    };
  }

  let reason: DeniedReason = 'PAGE_DISABLED';
  if (hiddenBy.some((cause) => cause.type === 'section')) {
    reason = 'SECTION_DISABLED';
  } else if (hiddenBy.some((cause) => cause.key !== pageKey)) {
    reason = 'ANCESTOR_DISABLED';
  }

  return {
    allowed: false,
    pageKey,
    sectionKey: flat.sectionKey,
    reason,
    hiddenBy,
  };
}

export function isPageAllowed(
  surface: Surface,
  statesOrLookup: readonly AccessState[] | StateLookup,
  pageKey: string,
  catalog: Catalog = DASHBOARD_CATALOG,
): boolean {
  return getPageDecision(surface, statesOrLookup, pageKey, catalog).allowed;
}

export function isSectionAllowed(
  surface: Surface,
  statesOrLookup: readonly AccessState[] | StateLookup,
  sectionKey: string,
  catalog: Catalog = DASHBOARD_CATALOG,
): boolean {
  const flat = getCatalogIndex(catalog).sections[surface].get(sectionKey);
  if (!flat) return false;
  if (!flat.gateable) return true;
  const lookup = Array.isArray(statesOrLookup)
    ? createStateLookup(statesOrLookup)
    : (statesOrLookup as StateLookup);
  return getRawEnabled(lookup, surface, 'section', sectionKey);
}

/**
 * Returns the full navigation tree for an audience, including disabled pages
 * and sections. Disabled entries stay visible (with `allowed: false`) so users
 * can click them and see the access-denied screen. Only internal pages marked
 * `hiddenInNav` are omitted from navigation.
 */
export function getVisibleNavigation(
  surface: Surface,
  statesOrLookup: readonly AccessState[] | StateLookup,
  catalog: Catalog = DASHBOARD_CATALOG,
): VisibleSection[] {
  const lookup = Array.isArray(statesOrLookup)
    ? createStateLookup(statesOrLookup)
    : (statesOrLookup as StateLookup);
  const catalogIndex = getCatalogIndex(catalog);
  const sections: VisibleSection[] = [];

  const mapPages = (pages: PageDef[]): VisiblePage[] => {
    const result: VisiblePage[] = [];
    for (const page of pages) {
      if (page.hiddenInNav) continue;
      const decision = getPageDecision(surface, lookup, page.key, catalog);
      result.push({
        key: page.key,
        label: page.label,
        icon: page.icon,
        href: page.href,
        views: page.views ?? [],
        children: page.children ? mapPages(page.children) : [],
        allowed: decision.allowed,
      });
    }
    return result;
  };

  for (const flatSection of catalogIndex.surfaceSections[surface]) {
    const sectionAllowed =
      !flatSection.gateable ||
      getRawEnabled(lookup, surface, 'section', flatSection.section.key);
    const pages = mapPages(flatSection.section.pages);
    if (pages.length === 0) continue;
    sections.push({
      key: flatSection.section.key,
      label: flatSection.section.label,
      icon: flatSection.section.icon,
      pages,
      allowed: sectionAllowed,
    });
  }

  return sections;
}

/** Every gateable page whose full ancestor chain is enabled (excluding core). */
export function getEffectivelyVisiblePages(
  surface: Surface,
  statesOrLookup: readonly AccessState[] | StateLookup,
  catalog: Catalog = DASHBOARD_CATALOG,
): string[] {
  const lookup = Array.isArray(statesOrLookup)
    ? createStateLookup(statesOrLookup)
    : (statesOrLookup as StateLookup);
  const flatPages = getCatalogIndex(catalog).surfacePages[surface];
  return flatPages
    .filter((flat) => flat.gateable && getPageDecision(surface, lookup, flat.page.key, catalog).allowed)
    .map((flat) => flat.page.key);
}

/** Applies changes to a state list without mutating the input. */
export function applyAccessChanges(
  states: readonly AccessState[],
  changes: readonly AccessChange[],
): AccessState[] {
  const map = new Map<string, AccessState>();
  for (const state of states) {
    map.set(stateRowId(state.surface, state.type, state.key), { ...state });
  }
  for (const change of changes) {
    map.set(stateRowId(change.surface, change.type, change.key), {
      surface: change.surface,
      type: change.type,
      key: change.key,
      enabled: change.enabled,
    });
  }
  return Array.from(map.values());
}

/** Validates a change set against a catalog. DTO-level shape checks happen earlier. */
export function validateAccessChanges(
  changes: readonly AccessChange[],
  catalog: Catalog = DASHBOARD_CATALOG,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const index = getCatalogIndex(catalog);

  changes.forEach((change, i) => {
    if (!SURFACES.includes(change.surface)) {
      issues.push({
        index: i,
        code: 'UNKNOWN_SURFACE',
        message: `Unknown surface "${String(change.surface)}"`,
      });
      return;
    }
    if (!ENTITY_TYPES.includes(change.type)) {
      issues.push({
        index: i,
        code: 'UNKNOWN_ENTITY_TYPE',
        message: `Unknown entity type "${String(change.type)}"`,
      });
      return;
    }

    if (change.type === 'section') {
      const section = index.sections[change.surface].get(change.key);
      if (!section) {
        const existsElsewhere = SURFACES.some(
          (surface) =>
            surface !== change.surface && index.sections[surface].has(change.key),
        );
        issues.push({
          index: i,
          code: existsElsewhere ? 'SURFACE_MISMATCH' : 'UNKNOWN_ACCESS_KEY',
          message: existsElsewhere
            ? `Section "${change.key}" does not exist on the ${change.surface} surface`
            : `Unknown section key "${change.key}"`,
        });
        return;
      }
      if (!section.gateable) {
        issues.push({
          index: i,
          code: 'SECTION_NOT_GATEABLE',
          message: `Section "${change.key}" contains always-on pages and cannot be disabled`,
        });
      }
      return;
    }

    const page = index.pages[change.surface].get(change.key);
    if (!page) {
      const otherSurface = SURFACES.find(
        (surface) =>
          surface !== change.surface &&
          index.pages[surface].has(change.key),
      );
      // A key may exist on both surfaces. Only report mismatch when it exists
      // on another surface but not this one.
      issues.push({
        index: i,
        code: otherSurface ? 'SURFACE_MISMATCH' : 'UNKNOWN_ACCESS_KEY',
        message: otherSurface
          ? `Page "${change.key}" does not exist on the ${change.surface} surface`
          : `Unknown page key "${change.key}"`,
      });
      return;
    }
    if (!page.gateable) {
      issues.push({
        index: i,
        code: 'CORE_ITEM_LOCKED',
        message: `Page "${change.key}" is always available and cannot be disabled`,
      });
    }
  });

  return issues;
}

export function normalizeAccessChanges(
  changes: readonly AccessChange[],
): AccessChange[] {
  const unique = new Map<string, AccessChange>();
  for (const change of changes) {
    if (typeof change.enabled !== 'boolean') continue;
    unique.set(stateRowId(change.surface, change.type, change.key), { ...change });
  }
  return Array.from(unique.values());
}

export { getCatalogIndex };
