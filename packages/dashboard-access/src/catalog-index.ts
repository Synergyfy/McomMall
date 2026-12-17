import { DASHBOARD_CATALOG } from './catalog';
import type {
  Catalog,
  PageDef,
  SectionDef,
  Surface,
  SurfaceCatalog,
} from './types';

export interface FlatPage {
  surface: Surface;
  sectionKey: string;
  sectionLabel: string;
  section: SectionDef;
  page: PageDef;
  /** Gateable page ancestors, outermost first. */
  ancestorKeys: string[];
  gateable: boolean;
  sectionGateable: boolean;
}

export interface FlatSection {
  surface: Surface;
  section: SectionDef;
  gateable: boolean;
}

export interface CatalogIndex {
  catalog: Catalog;
  pages: Record<Surface, Map<string, FlatPage>>;
  surfacePages: Record<Surface, FlatPage[]>;
  sections: Record<Surface, Map<string, FlatSection>>;
  surfaceSections: Record<Surface, FlatSection[]>;
}

const indexCache = new WeakMap<Catalog, CatalogIndex>();

function containsCore(pages: PageDef[]): boolean {
  return pages.some(
    (page) => Boolean(page.core) || (page.children ? containsCore(page.children) : false),
  );
}

function addPages(
  surface: Surface,
  section: SectionDef,
  sectionGateable: boolean,
  pages: PageDef[],
  ancestorKeys: string[],
  out: FlatPage[],
) {
  for (const page of pages) {
    const gateable = !page.core;
    out.push({
      surface,
      sectionKey: section.key,
      sectionLabel: section.label,
      section,
      page,
      ancestorKeys,
      gateable,
      sectionGateable,
    });
    if (page.children?.length) {
      addPages(
        surface,
        section,
        sectionGateable,
        page.children,
        gateable ? [...ancestorKeys, page.key] : ancestorKeys,
        out,
      );
    }
  }
}

export function getCatalogIndex(catalog: Catalog = DASHBOARD_CATALOG): CatalogIndex {
  const cached = indexCache.get(catalog);
  if (cached) return cached;

  const pages: Record<Surface, Map<string, FlatPage>> = {
    customer: new Map(),
    business: new Map(),
  };
  const surfacePages: Record<Surface, FlatPage[]> = { customer: [], business: [] };
  const sections: Record<Surface, Map<string, FlatSection>> = {
    customer: new Map(),
    business: new Map(),
  };
  const surfaceSections: Record<Surface, FlatSection[]> = {
    customer: [],
    business: [],
  };

  for (const surface of ['customer', 'business'] as const) {
    const surfaceCatalog: SurfaceCatalog | undefined = catalog.surfaces[surface];
    if (!surfaceCatalog) throw new Error(`Catalog is missing surface "${surface}"`);

    for (const section of surfaceCatalog.sections) {
      if (sections[surface].has(section.key)) {
        throw new Error(`Duplicate section key "${section.key}" on ${surface}`);
      }
      const gateable = !containsCore(section.pages);
      const flatSection: FlatSection = { surface, section, gateable };
      sections[surface].set(section.key, flatSection);
      surfaceSections[surface].push(flatSection);

      const before = surfacePages[surface].length;
      addPages(surface, section, gateable, section.pages, [], surfacePages[surface]);
      for (let i = before; i < surfacePages[surface].length; i++) {
        const node = surfacePages[surface][i];
        if (pages[surface].has(node.page.key)) {
          throw new Error(
            `Duplicate page key "${node.page.key}" on ${surface} (section ${section.key})`,
          );
        }
        pages[surface].set(node.page.key, node);
      }
    }
  }

  const index: CatalogIndex = { catalog, pages, surfacePages, sections, surfaceSections };
  indexCache.set(catalog, index);
  return index;
}

export function getFlatPage(
  surface: Surface,
  pageKey: string,
  catalog: Catalog = DASHBOARD_CATALOG,
): FlatPage | null {
  return getCatalogIndex(catalog).pages[surface].get(pageKey) ?? null;
}

export function getFlatSection(
  surface: Surface,
  sectionKey: string,
  catalog: Catalog = DASHBOARD_CATALOG,
): FlatSection | null {
  return getCatalogIndex(catalog).sections[surface].get(sectionKey) ?? null;
}
