'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  useGetMarketplaceLocations,
  useSearchMarketplaceLocations,
} from '@/service/marketplace/discovery';
import {
  MarketplaceLocationFacet,
  MarketplaceLocationLevel,
  MarketplaceLocationSearchResult,
  ResolvedMarketplaceLocation,
} from '@/service/marketplace/types';
import { cn } from '@/lib/utils';

export type MarketplaceLocationSelection =
  | { level: 'all'; name: string }
  | { level: 'near'; name: string }
  | { level: MarketplaceLocationLevel; id: string; name: string };

interface MarketplaceLocationPickerProps {
  selection: MarketplaceLocationSelection;
  resolved?: ResolvedMarketplaceLocation;
  isResolving?: boolean;
  onSelect: (selection: MarketplaceLocationSelection) => void;
  onUseMyLocation: () => void;
}

const LEVEL_LABEL: Record<MarketplaceLocationLevel, string> = {
  city: 'City',
  borough: 'Borough',
  'high-street': 'High Street',
  'local-mall': 'Local Mall',
  area: 'Area',
  postcode: 'Postcode',
};

const DEPTH_LEVEL: MarketplaceLocationLevel[] = [
  'city',
  'borough',
  'high-street',
  'local-mall',
];

const NEXT_LEVEL_LABEL: Partial<Record<MarketplaceLocationLevel, string>> = {
  city: 'boroughs',
  borough: 'high streets',
  'high-street': 'local malls',
};

interface FlatFacet {
  node: MarketplaceLocationFacet;
  level: MarketplaceLocationLevel;
  path: string[];
}

function flatten(
  nodes: MarketplaceLocationFacet[],
  depth = 0,
  parents: string[] = [],
): FlatFacet[] {
  return nodes.flatMap((node) => {
    const path = [...parents, node.name];
    const level = DEPTH_LEVEL[depth] || 'local-mall';
    return [
      { node, level, path },
      ...flatten(node.children || [], depth + 1, path),
    ];
  });
}

const isSameSelection = (
  selection: MarketplaceLocationSelection,
  node: MarketplaceLocationFacet,
  level: MarketplaceLocationLevel,
) =>
  selection.level === level &&
  'id' in selection &&
  selection.id === node.id;

/** Ancestors of a node, used to reopen the modal on the selected branch. */
function findAncestors(
  nodes: MarketplaceLocationFacet[],
  id: string,
  parents: MarketplaceLocationFacet[] = [],
): MarketplaceLocationFacet[] | null {
  for (const node of nodes) {
    if (node.id === id) return parents;
    const found = findAncestors(node.children || [], id, [...parents, node]);
    if (found) return found;
  }
  return null;
}

export default function MarketplaceLocationPicker({
  selection,
  resolved,
  isResolving,
  onSelect,
  onUseMyLocation,
}: MarketplaceLocationPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [path, setPath] = useState<MarketplaceLocationFacet[]>([]);
  const hasRestoredRef = useRef(false);
  const { data: facets, isLoading } = useGetMarketplaceLocations();
  const { data: searchResponse } = useSearchMarketplaceLocations(debouncedSearch);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // When the modal first opens, restore the columns for the location that is
  // currently applied (e.g. a saved local mall shows its city/borough/high
  // street columns). After that, reopening keeps whatever level was last open.
  useEffect(() => {
    if (!open || !facets || hasRestoredRef.current) return;
    hasRestoredRef.current = true;
    if (selection.level === 'all' || selection.level === 'near') return;
    if (!('id' in selection)) return;
    const ancestors = findAncestors(facets.cities || [], selection.id);
    setPath(ancestors ?? []);
  }, [open, facets, selection]);

  const allNodes = useMemo(() => {
    const hierarchy = flatten(facets?.cities || []);
    const areas: FlatFacet[] = (facets?.areas || []).map((node) => ({
      node,
      level: 'area',
      path: [node.name],
    }));
    return [...hierarchy, ...areas];
  }, [facets?.cities, facets?.areas]);

  const searchResults = useMemo<MarketplaceLocationSearchResult[]>(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];

    const local = allNodes
      .filter(
        (item) =>
          item.node.name.toLowerCase().includes(query) ||
          item.path.some((part) => part.toLowerCase().includes(query)),
      )
      .map((item) => ({
        level: item.level,
        id: item.node.id,
        name: item.node.name,
        count: item.node.count,
        path: item.path,
      }));

    const remote = searchResponse?.results || [];
    const seen = new Set<string>();
    return [...local, ...remote]
      .filter((result) => {
        const key = `${result.level}:${result.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 40);
  }, [allNodes, search, searchResponse]);

  const triggerLabel =
    selection.level === 'all'
      ? 'All locations'
      : selection.level === 'near'
        ? `Near ${selection.name}`
        : selection.name;

  // Closing only clears the search box; the drilled columns are kept so the
  // modal reopens exactly where the shopper left it.
  const reset = () => {
    setSearch('');
  };

  const handleSelect = (
    node: MarketplaceLocationFacet,
    level: MarketplaceLocationLevel,
  ) => {
    // Leave the columns on the branch that was just selected.
    setPath(findAncestors(facets?.cities || [], node.id) ?? []);
    onSelect({ level, id: node.id, name: node.name });
    setOpen(false);
    reset();
  };

  const handleDrill = (node: MarketplaceLocationFacet, depth: number) => {
    setPath((current) => [...current.slice(0, depth), node]);
  };

  // Column i shows the children of path[i - 1] at depth i.
  const columns = useMemo(() => {
    const list: {
      title: string;
      level: MarketplaceLocationLevel;
      depth: number;
      nodes: MarketplaceLocationFacet[];
      emptyLabel: string;
    }[] = [
      {
        title: 'Cities with businesses',
        level: 'city',
        depth: 0,
        nodes: facets?.cities || [],
        emptyLabel: 'No cities with businesses yet.',
      },
    ];

    path.forEach((node, index) => {
      const level = DEPTH_LEVEL[index + 1];
      if (!level) return;
      list.push({
        title: `${LEVEL_LABEL[level]}s in ${node.name}`,
        level,
        depth: index + 1,
        nodes: node.children || [],
        emptyLabel: `No ${LEVEL_LABEL[level].toLowerCase()}s in ${node.name} yet.`,
      });
    });

    return list;
  }, [facets?.cities, path]);

  const activeColumn = columns[columns.length - 1];
  const areasFooter =
    (facets?.areas?.length || 0) > 0 ? (
      <AreaColumn
        areas={facets?.areas || []}
        selection={selection}
        onSelect={handleSelect}
      />
    ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-11 items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition-colors hover:border-orange-300 hover:bg-orange-50/50"
      >
        <MapPin className="h-4 w-4 text-orange-500" />
        <span className="hidden text-xs font-medium text-gray-400 sm:inline">
          Deliver to
        </span>
        <span className="max-w-[150px] truncate text-gray-900 sm:max-w-[220px]">
          {triggerLabel}
        </span>
        {isResolving ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
        )}
      </button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogContent className="max-h-[90vh] w-[calc(100vw-2rem)] max-w-[1080px] gap-0 overflow-hidden p-0 sm:max-w-[1080px]">
          <DialogHeader className="border-b border-gray-100 p-4 pr-12 text-left">
            <DialogTitle className="text-sm font-bold text-gray-900">
              Choose your location
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-xs text-gray-500">
              Products, services, vouchers, gift cards and coupons are shown for
              the sellers in your area.
            </DialogDescription>
            <div className="mt-3 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search postcode, city, borough, high street or mall"
                className="h-9 bg-gray-50 pl-9 text-sm"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0 gap-1.5 text-xs"
              onClick={() => {
                setPath([]);
                onUseMyLocation();
                reset();
                setOpen(false);
              }}
              disabled={isResolving}
            >
              {isResolving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="h-3.5 w-3.5" />
              )}
              My location
            </Button>
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-orange-100 bg-orange-50/60 px-3 py-2 text-[11px] leading-5 text-orange-900">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" />
              <span>
                Tap a location&apos;s <strong>name</strong> to filter by that
                city, borough, high street or mall. Tap anywhere else on the row
                — or the{' '}
                <span className="inline-flex items-center gap-0.5 rounded bg-white px-1 font-semibold text-orange-600">
                  arrow <ChevronRight className="h-3 w-3" />
                </span>{' '}
                — to narrow down to the next level.
              </span>
            </div>
          </DialogHeader>

          <div className="max-h-[min(65vh,460px)] overflow-y-auto">
          {search ? (
            <div className="space-y-0.5 p-2">
              {searchResults.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-gray-500">
                  No matching locations yet.
                </p>
              ) : (
                searchResults.map((result) => (
                  <button
                    key={`${result.level}-${result.id}-${result.path.join('/')}`}
                    type="button"
                    onClick={() => {
                      setPath(
                        findAncestors(facets?.cities || [], result.id) ?? [],
                      );
                      onSelect({
                        level: result.level,
                        id: result.id,
                        name: result.name,
                      });
                      setOpen(false);
                      reset();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-gray-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-gray-900">
                        {result.name}
                        <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                          {LEVEL_LABEL[result.level]}
                        </span>
                      </span>
                      <span className="block truncate text-xs text-gray-400">
                        {result.path.join(' › ')}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                      {result.count}
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-1 border-b border-gray-100 bg-gray-50/60 p-2 sm:grid-cols-2">
                <OptionRow
                  icon={<MapPin className="h-4 w-4 text-orange-500" />}
                  title="All locations"
                  subtitle="Show everything on the marketplace"
                  selected={selection.level === 'all'}
                  onClick={() => {
                    setPath([]);
                    onSelect({ level: 'all', name: 'All locations' });
                    setOpen(false);
                    reset();
                  }}
                />
                {resolved?.scope && (
                  <OptionRow
                    icon={<Navigation className="h-4 w-4 text-blue-500" />}
                    title={`Near ${resolved.scope.name}`}
                    subtitle="Local mall → high street → borough → city"
                    selected={selection.level === 'near'}
                    onClick={() => {
                      setPath([]);
                      onSelect({
                        level: 'near',
                        name: resolved.scope?.name || 'you',
                      });
                      setOpen(false);
                      reset();
                    }}
                  />
                )}
              </div>

              {isLoading && !facets ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-orange-500" />
                </div>
              ) : (
                <>
                  {/* Mobile and tablet: one step at a time with a back control. */}
                  <div className="lg:hidden">
                    {path.length > 0 && (
                      <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPath((current) => current.slice(0, -1))
                          }
                          className="flex shrink-0 items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-200"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          Back
                        </button>
                        <p className="min-w-0 flex-1 truncate text-xs text-gray-500">
                          {path.map((node) => node.name).join(' › ')}
                        </p>
                      </div>
                    )}
                    <LocationColumn
                      key={`mobile-${activeColumn.level}-${activeColumn.depth}`}
                      title={activeColumn.title}
                      level={activeColumn.level}
                      depth={activeColumn.depth}
                      nodes={activeColumn.nodes}
                      emptyLabel={activeColumn.emptyLabel}
                      selection={selection}
                      activePath={path}
                      onSelect={handleSelect}
                      onDrill={handleDrill}
                      footer={
                        activeColumn.depth === 0 ? areasFooter : null
                      }
                      className="min-w-0 border-r-0"
                    />
                  </div>

                  {/* Desktop: all levels side by side. */}
                  <div className="hidden overflow-x-auto lg:flex">
                    {columns.map((column, index) => (
                      <LocationColumn
                        key={`${column.level}-${column.depth}`}
                        title={column.title}
                        level={column.level}
                        depth={column.depth}
                        nodes={column.nodes}
                        emptyLabel={column.emptyLabel}
                        selection={selection}
                        activePath={path}
                        onSelect={handleSelect}
                        onDrill={handleDrill}
                        footer={index === 0 ? areasFooter : null}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function LocationColumn({
  title,
  level,
  depth,
  nodes,
  emptyLabel,
  selection,
  activePath,
  onSelect,
  onDrill,
  footer,
  className,
}: {
  title: string;
  level: MarketplaceLocationLevel;
  depth: number;
  nodes: MarketplaceLocationFacet[];
  emptyLabel: string;
  selection: MarketplaceLocationSelection;
  activePath: MarketplaceLocationFacet[];
  onSelect: (
    node: MarketplaceLocationFacet,
    level: MarketplaceLocationLevel,
  ) => void;
  onDrill: (node: MarketplaceLocationFacet, depth: number) => void;
  footer?: React.ReactNode;
  className?: string;
}) {
  const nextLabel = NEXT_LEVEL_LABEL[level];

  return (
    <div
      className={cn(
        'min-w-[220px] flex-1 snap-start border-r border-gray-100 last:border-r-0',
        className,
      )}
    >
      <p className="sticky top-0 z-10 truncate bg-white/95 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400 backdrop-blur">
        {title}
      </p>
      <div className="p-1.5">
        {nodes.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-gray-400">
            {emptyLabel}
          </p>
        ) : (
          nodes.map((node) => {
            const selected = isSameSelection(selection, node, level);
            const expanded = activePath.some((item) => item.id === node.id);
            const hasChildren = Boolean(node.children?.length);

            return (
              <div
                key={node.id}
                onClick={() =>
                  hasChildren
                    ? onDrill(node, depth)
                    : onSelect(node, level)
                }
                className={cn(
                  'group flex items-center gap-1 rounded-lg pr-1 transition-colors',
                  hasChildren ? 'cursor-pointer' : 'cursor-default',
                  selected ? 'bg-orange-50' : 'hover:bg-gray-50',
                )}
              >
                <span
                  className={cn(
                    'ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums',
                    selected
                      ? 'bg-orange-500 text-white'
                      : 'bg-orange-50 text-orange-600 ring-1 ring-orange-100',
                  )}
                >
                  {node.count}
                </span>
                <div className="min-w-0 flex-1 px-1 py-2">
                  {/* Only the name text itself selects; the rest of the row drills. */}
                  <button
                    type="button"
                    aria-label={`Filter by ${node.name}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(node, level);
                    }}
                    className="inline-block max-w-full truncate text-left text-sm font-medium text-gray-900 transition-colors hover:text-orange-700"
                  >
                    {node.name}
                  </button>
                  <span className="flex flex-wrap items-center gap-x-1 text-[11px] text-gray-400">
                    <span>
                      {node.count === 1 ? 'business' : 'businesses'}
                    </span>
                    <span className="text-gray-300">·</span>
                    <button
                      type="button"
                      aria-label={`Use ${node.name} to filter`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(node, level);
                      }}
                      className="font-semibold text-orange-600 underline decoration-dotted underline-offset-2 transition-colors hover:text-orange-700"
                    >
                      Use this{' '}
                      {level === 'local-mall'
                        ? 'mall'
                        : LEVEL_LABEL[level].toLowerCase()}
                    </button>
                  </span>
                </div>

                {selected && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                )}

                {hasChildren && nextLabel ? (
                  <button
                    type="button"
                    aria-label={`See ${nextLabel} in ${node.name}`}
                    title={`See ${nextLabel}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onDrill(node, depth);
                    }}
                    className={cn(
                      'flex shrink-0 items-center gap-0.5 rounded-md p-2 text-[11px] font-semibold transition-colors',
                      expanded
                        ? 'bg-orange-100 text-orange-700'
                        : 'bg-orange-50 text-orange-600 hover:bg-orange-100 hover:text-orange-700',
                    )}
                  >
                    <span className="lg:hidden">Narrow</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={`Select ${node.name}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(node, level);
                    }}
                    className={cn(
                      'mr-1 rounded-md p-1.5 transition-colors',
                      selected
                        ? 'text-orange-500'
                        : 'text-gray-300 hover:bg-white hover:text-orange-500',
                    )}
                  >
                    <Check className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
      {footer}
    </div>
  );
}

function AreaColumn({
  areas,
  selection,
  onSelect,
}: {
  areas: MarketplaceLocationFacet[];
  selection: MarketplaceLocationSelection;
  onSelect: (
    node: MarketplaceLocationFacet,
    level: MarketplaceLocationLevel,
  ) => void;
}) {
  return (
    <div className="mt-1 border-t border-gray-100 p-1.5 pt-2">
      <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
        Areas from saved postcodes
      </p>
      {areas.map((area) => {
        const selected = isSameSelection(selection, area, 'area');
        return (
          <button
            key={area.id}
            type="button"
            onClick={() => onSelect(area, 'area')}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors',
              selected ? 'bg-orange-50' : 'hover:bg-gray-50',
            )}
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums',
                selected
                  ? 'bg-orange-500 text-white'
                  : 'bg-orange-50 text-orange-600 ring-1 ring-orange-100',
              )}
            >
              {area.count}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-gray-900">
                {area.name}
              </span>
              <span className="block text-[11px] text-gray-400">
                {area.count === 1 ? 'business' : 'businesses'}
              </span>
            </span>
            {selected && <Check className="h-3.5 w-3.5 text-orange-500" />}
          </button>
        );
      })}
    </div>
  );
}

function OptionRow({
  icon,
  title,
  subtitle,
  count,
  selected,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  count?: number;
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-white',
        selected && 'bg-orange-50/70',
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gray-900">
          {title}
        </span>
        {subtitle && (
          <span className="block truncate text-xs text-gray-400">
            {subtitle}
          </span>
        )}
      </span>
      {count !== undefined && (
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
          {count}
        </span>
      )}
      {selected && <Check className="h-4 w-4 shrink-0 text-orange-500" />}
    </button>
  );
}
