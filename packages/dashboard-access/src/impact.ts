import { DASHBOARD_CATALOG } from './catalog';
import { getCatalogIndex } from './catalog-index';
import {
  applyAccessChanges,
  createStateLookup,
  getEffectivelyVisiblePages,
  getPageDecision,
  getRawEnabled,
  normalizeAccessChanges,
  stateRowId,
} from './resolver';
import type {
  AccessChange,
  AccessState,
  Catalog,
  ImpactPageRef,
  ImpactResult,
  Surface,
  SurfaceImpact,
} from './types';
import { SURFACES } from './types';

/**
 * Computes the raw flag differences and the effective user-visible page changes
 * between committed state and a proposed draft.
 */
export function computeImpact(
  currentStates: readonly AccessState[],
  proposedChanges: readonly AccessChange[],
  catalog: Catalog = DASHBOARD_CATALOG,
): ImpactResult {
  const changes = normalizeAccessChanges(proposedChanges);
  const currentLookup = createStateLookup(currentStates);
  const rawChanges: AccessChange[] = [];

  for (const change of changes) {
    const currentValue = getRawEnabled(
      currentLookup,
      change.surface,
      change.type,
      change.key,
    );
    if (currentValue !== change.enabled) {
      rawChanges.push({ ...change });
    }
  }

  const draftStates = applyAccessChanges(currentStates, changes);
  const index = getCatalogIndex(catalog);
  const surfaces = {} as Record<Surface, SurfaceImpact>;

  for (const surface of SURFACES) {
    const beforeKeys = new Set(
      getEffectivelyVisiblePages(surface, currentLookup, catalog),
    );
    const afterKeys = new Set(
      getEffectivelyVisiblePages(surface, draftStates, catalog),
    );

    const toRef = (key: string, inherited: boolean): ImpactPageRef => {
      const flat = index.pages[surface].get(key);
      if (!flat) throw new Error(`Unknown page ${surface}:${key}`);
      return {
        surface,
        key: flat.page.key,
        label: flat.page.label,
        sectionKey: flat.sectionKey,
        sectionLabel: flat.sectionLabel,
        inherited,
      };
    };

    const newlyHidden: ImpactPageRef[] = [];
    for (const key of beforeKeys) {
      if (afterKeys.has(key)) continue;
      const decision = getPageDecision(surface, draftStates, key, catalog);
      const ownFlagDisabled = decision.hiddenBy.some(
        (cause) => cause.type === 'page' && cause.key === key,
      );
      newlyHidden.push(toRef(key, !ownFlagDisabled));
    }

    const newlyAvailable: ImpactPageRef[] = [];
    for (const key of afterKeys) {
      if (!beforeKeys.has(key)) newlyAvailable.push(toRef(key, false));
    }

    surfaces[surface] = { surface, newlyHidden, newlyAvailable };
  }

  return {
    surfaces,
    rawChanges,
    hasVisibleChange: SURFACES.some(
      (surface) =>
        surfaces[surface].newlyHidden.length > 0 ||
        surfaces[surface].newlyAvailable.length > 0,
    ),
  };
}

export function diffStates(
  currentStates: readonly AccessState[],
  draftStates: readonly AccessState[],
): AccessChange[] {
  const current = createStateLookup(currentStates);
  const draft = createStateLookup(draftStates);
  const keys = new Set<string>();
  for (const state of [...currentStates, ...draftStates]) {
    keys.add(stateRowId(state.surface, state.type, state.key));
  }
  const result: AccessChange[] = [];
  for (const key of keys) {
    if ((current.get(key) ?? true) === (draft.get(key) ?? true)) continue;
    const parts = key.split(':');
    const surface = parts[0] as Surface;
    const type = parts[1] as 'section' | 'page';
    const entityKey = parts.slice(2).join(':');
    // Read the canonical surface/type/key shape from the draft if present.
    const source =
      draftStates.find(
        (state) =>
          state.surface === surface &&
          state.type === type &&
          state.key === entityKey,
      ) ??
      currentStates.find(
        (state) =>
          state.surface === surface &&
          state.type === type &&
          state.key === entityKey,
      );
    if (!source) continue;
    result.push({
      surface: source.surface,
      type: source.type,
      key: source.key,
      enabled: draft.get(key) ?? true,
    });
  }
  return result;
}
