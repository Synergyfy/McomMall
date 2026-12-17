import { DASHBOARD_CATALOG } from './catalog';
import { getCatalogIndex } from './catalog-index';
import type { Catalog, RouteResolution, Surface } from './types';

interface CompiledRoute {
  pattern: string;
  regex: RegExp;
  pageKey: string;
  sectionKey: string;
  ancestorKeys: string[];
  specificity: number;
}

export interface RouteRegistry {
  surface: Surface;
  routes: CompiledRoute[];
}

const registryCache = new WeakMap<Catalog, Record<Surface, RouteRegistry>>();

/** Strips query/hash and normalizes trailing slashes. Case is preserved. */
export function normalizePathname(input: string): string {
  let path = String(input || '/').trim();
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      // fall through with the raw value
    }
  }
  path = path.split(/[?#]/, 1)[0] || '/';
  if (!path.startsWith('/')) path = `/${path}`;
  while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return path || '/';
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compilePattern(pattern: string): { regex: RegExp; specificity: number } {
  const normalized = normalizePathname(pattern);
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) {
    return { regex: /^\/$/, specificity: 0 };
  }
  let source = '^';
  let staticCount = 0;
  let paramCount = 0;
  let hasWildcard = false;
  for (const segment of segments) {
    if (segment.startsWith(':')) {
      if (segment.endsWith('*')) {
        hasWildcard = true;
        source += '(?:/.*)?';
      } else {
        paramCount += 1;
        source += '/[^/]+';
      }
    } else {
      staticCount += 1;
      source += `/${escapeRegex(segment)}`;
    }
  }
  source += '$';
  const specificity =
    hasWildcard ? -1 : staticCount * 100 + paramCount * 10 + segments.length;
  return { regex: new RegExp(source), specificity };
}

export function buildRouteRegistry(
  surface: Surface,
  catalog: Catalog = DASHBOARD_CATALOG,
): RouteRegistry {
  const index = getCatalogIndex(catalog);
  const routes: CompiledRoute[] = [];
  const seenPatterns = new Map<string, string>();

  for (const flat of index.surfacePages[surface]) {
    for (const pattern of flat.page.routes) {
      const normalizedPattern = normalizePathname(pattern);
      const existing = seenPatterns.get(normalizedPattern);
      if (existing) {
        throw new Error(
          `Route "${normalizedPattern}" is owned by both "${existing}" and "${flat.page.key}" on ${surface}`,
        );
      }
      seenPatterns.set(normalizedPattern, flat.page.key);
      const { regex, specificity } = compilePattern(normalizedPattern);
      routes.push({
        pattern: normalizedPattern,
        regex,
        pageKey: flat.page.key,
        sectionKey: flat.sectionKey,
        ancestorKeys: flat.ancestorKeys,
        specificity,
      });
    }
  }

  routes.sort((a, b) => b.specificity - a.specificity);
  return { surface, routes };
}

export function getRouteRegistry(
  surface: Surface,
  catalog: Catalog = DASHBOARD_CATALOG,
): RouteRegistry {
  let bySurface = registryCache.get(catalog);
  if (!bySurface) {
    bySurface = {} as Record<Surface, RouteRegistry>;
    registryCache.set(catalog, bySurface);
  }
  if (!bySurface[surface]) {
    bySurface[surface] = buildRouteRegistry(surface, catalog);
  }
  return bySurface[surface];
}

export function resolveRoute(
  surface: Surface,
  pathname: string,
  catalog: Catalog = DASHBOARD_CATALOG,
): RouteResolution | null {
  const normalized = normalizePathname(pathname);
  const registry = getRouteRegistry(surface, catalog);
  for (const route of registry.routes) {
    if (route.regex.test(normalized)) {
      return {
        sectionKey: route.sectionKey,
        pageKey: route.pageKey,
        ancestorKeys: route.ancestorKeys,
      };
    }
  }
  return null;
}

export function getAllOwnedRoutePatterns(
  surface: Surface,
  catalog: Catalog = DASHBOARD_CATALOG,
): { pattern: string; pageKey: string }[] {
  return getCatalogIndex(catalog).surfacePages[surface].flatMap((flat) =>
    flat.page.routes.map((pattern) => ({
      pattern: normalizePathname(pattern),
      pageKey: flat.page.key,
    })),
  );
}
