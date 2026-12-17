'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  Dot,
  Lock,
  ShieldCheck,
  Users,
  Building2,
} from 'lucide-react';
import {
  DASHBOARD_CATALOG,
  createStateLookup,
  diffStates,
  getCatalogIndex,
  getPageDecision,
  getRawEnabled,
  stateRowId,
  type AccessState,
  type EntityType,
  type PageDef,
  type Surface,
} from '@mcommall/dashboard-access';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { getAdminNavIcon } from './icons';

interface AccessEditorProps {
  draft: AccessState[];
  baselineStates: AccessState[];
  activeSurface: Surface;
  onSurfaceChange: (surface: Surface) => void;
  onToggle: (
    surface: Surface,
    type: EntityType,
    key: string,
    enabled: boolean,
  ) => void;
}

export function AccessEditor({
  draft,
  baselineStates,
  activeSurface,
  onSurfaceChange,
  onToggle,
}: AccessEditorProps) {
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});
  const draftLookup = useMemo(() => createStateLookup(draft), [draft]);
  const baselineLookup = useMemo(
    () => createStateLookup(baselineStates),
    [baselineStates],
  );
  const changes = useMemo(
    () => diffStates(baselineStates, draft),
    [baselineStates, draft],
  );
  const index = useMemo(() => getCatalogIndex(DASHBOARD_CATALOG), []);

  const pendingBySurface = useMemo(
    () => ({
      business: changes.filter((c) => c.surface === 'business').length,
      customer: changes.filter((c) => c.surface === 'customer').length,
    }),
    [changes],
  );

  const isRawDirty = (
    surface: Surface,
    type: EntityType,
    key: string,
  ): boolean => {
    const id = stateRowId(surface, type, key);
    const baseline = baselineStates.find(
      (s) => stateRowId(s.surface, s.type, s.key) === id,
    );
    const current = draft.find(
      (s) => stateRowId(s.surface, s.type, s.key) === id,
    );
    return (baseline?.enabled ?? true) !== (current?.enabled ?? true);
  };

  const renderPage = (page: PageDef, surface: Surface, depth = 0) => {
    const Icon = getAdminNavIcon(page.icon);
    const rawOwn = getRawEnabled(draftLookup, surface, 'page', page.key);
    const baselineRaw = baselineLookup.get(stateRowId(surface, 'page', page.key)) ?? true;
    const decision = getPageDecision(surface, draftLookup, page.key);
    const inheritedCauses = decision.hiddenBy.filter(
      (cause) => !(cause.type === 'page' && cause.key === page.key),
    );
    const inherited = inheritedCauses.length > 0;
    const dirty = baselineRaw !== rawOwn;
    const inheritedReason = inheritedCauses
      .map((cause) => cause.label)
      .join(', ');

    return (
      <div key={page.key} className={depth > 0 ? 'ml-5 border-l border-slate-200 pl-3' : ''}>
        <div
          className={cn(
            'flex items-start justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors',
            decision.allowed ? 'hover:bg-slate-50' : 'bg-slate-50/70',
          )}
          data-testid={`access-row-${surface}-${page.key}`}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <div
              className={cn(
                'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                decision.allowed
                  ? 'bg-orange-50 text-orange-600'
                  : 'bg-slate-200/70 text-slate-400',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    'text-sm font-semibold',
                    decision.allowed ? 'text-slate-800' : 'text-slate-500',
                  )}
                >
                  {page.label}
                </span>
                {dirty ? (
                  <span
                    className="inline-flex h-1.5 w-1.5 rounded-full bg-orange-500"
                    title="Unsaved change"
                    aria-label="Unsaved change"
                  />
                ) : null}
                {page.core ? (
                  <Badge
                    variant="outline"
                    className="gap-1 border-amber-200 bg-amber-50 px-1.5 py-0 text-[10px] font-bold uppercase tracking-wide text-amber-700"
                  >
                    <Lock className="h-2.5 w-2.5" />
                    Always on
                  </Badge>
                ) : null}
                {page.hiddenInNav ? (
                  <Badge
                    variant="outline"
                    className="border-slate-200 bg-white px-1.5 py-0 text-[10px] font-semibold text-slate-500"
                  >
                    Not in menu
                  </Badge>
                ) : null}
              </div>
              <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
                {page.core
                  ? 'Always available — cannot be turned off.'
                  : inherited
                    ? `Turned off with ${inheritedReason}. Page setting: ${
                        rawOwn ? 'On' : 'Off'
                      }${
                        rawOwn
                          ? ' — returns when the parent is turned back on.'
                          : ' — stays off when the parent is turned back on.'
                      }`
                    : rawOwn
                      ? page.href
                      : 'Off — stays in navigation; opening it shows the access message and its APIs are blocked.'}
              </p>
            </div>
          </div>
          <Switch
            checked={page.core ? true : rawOwn}
            disabled={page.core || inherited}
            onCheckedChange={(checked) =>
              onToggle(surface, 'page', page.key, checked)
            }
            aria-label={`${page.label} for ${surface} dashboard`}
            data-testid={`access-switch-${surface}-page-${page.key}`}
            className="mt-0.5 data-[state=checked]:bg-orange-500"
          />
        </div>
        {page.children?.length ? (
          <div className="mt-1 space-y-1">
            {page.children.map((child) =>
              renderPage(child, surface, depth + 1),
            )}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Surface selector */}
      <div className="border-b border-slate-200 p-3">
        <div
          role="tablist"
          aria-label="Dashboard surface"
          className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1"
        >
          {(
            [
              {
                id: 'business' as const,
                label: 'Business dashboard',
                icon: Building2,
              },
              {
                id: 'customer' as const,
                label: 'Customer dashboard',
                icon: Users,
              },
            ]
          ).map((tab) => {
            const TabIcon = tab.icon;
            const active = activeSurface === tab.id;
            const pending = pendingBySurface[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`${tab.label}`}
                data-testid={`surface-tab-${tab.id}`}
                onClick={() => onSurfaceChange(tab.id)}
                className={cn(
                  'flex min-w-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:text-sm',
                  active
                    ? 'bg-white text-orange-700 shadow-sm ring-1 ring-slate-200/70'
                    : 'text-slate-500 hover:text-slate-800',
                )}
              >
                <TabIcon className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {tab.id === 'business' ? 'Business' : 'Customer'}
                </span>
                {pending > 0 ? (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold text-white">
                    {pending}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <p className="mt-2 px-1 text-[11px] leading-4 text-slate-500">
          Customer and business switches are independent. Changes are not live
          until you review and save them.
        </p>
      </div>

      {/* Catalog tree */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {index.surfaceSections[activeSurface].map((flatSection) => {
          const section = flatSection.section;
          const collapsed = Boolean(collapsedSections[section.key]);
          const Icon = getAdminNavIcon(section.icon);
          const rawEnabled = getRawEnabled(
            draftLookup,
            activeSurface,
            'section',
            section.key,
          );
          const checked = flatSection.gateable ? rawEnabled : true;
          const dirty = isRawDirty(activeSurface, 'section', section.key);
          const allPages = index.surfacePages[activeSurface].filter(
            (p) => p.sectionKey === section.key,
          );
          const accessiblePages = allPages.filter((p) =>
            getPageDecision(activeSurface, draftLookup, p.page.key).allowed,
          ).length;
          const gateablePages = allPages.filter((p) => p.gateable).length;

          return (
            <section
              key={section.key}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              data-testid={`access-section-${activeSurface}-${section.key}`}
            >
              <div
                className={cn(
                  'flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-3',
                  flatSection.gateable && !checked
                    ? 'bg-slate-50'
                    : 'bg-gradient-to-r from-orange-50/60 to-white',
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedSections((prev) => ({
                        ...prev,
                        [section.key]: !prev[section.key],
                      }))
                    }
                    aria-expanded={!collapsed}
                    aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${section.label} section`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                  >
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 transition-transform',
                        collapsed && '-rotate-90',
                      )}
                    />
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.13em] text-slate-700">
                        <Icon className="h-3.5 w-3.5 text-orange-600" />
                        {section.label}
                      </span>
                      {dirty ? (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-orange-500"
                          title="Unsaved change"
                        />
                      ) : null}
                      {!flatSection.gateable ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                          <Lock className="h-2.5 w-2.5" />
                          Contains always-on pages
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {flatSection.gateable && !checked
                        ? `Section off — ${gateablePages} pages blocked when opened. Pages stay in navigation and individual page choices are preserved.`
                        : `${accessiblePages} of ${allPages.length} pages accessible${
                            allPages.length > gateablePages ? ' (including always-on)' : ''
                          }`}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!flatSection.gateable ? (
                    <ShieldCheck className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  ) : null}
                  <Switch
                    checked={checked}
                    disabled={!flatSection.gateable}
                    onCheckedChange={(value) =>
                      onToggle(activeSurface, 'section', section.key, value)
                    }
                    aria-label={`${section.label} section for ${activeSurface} dashboard`}
                    data-testid={`access-switch-${activeSurface}-section-${section.key}`}
                    className="data-[state=checked]:bg-orange-500"
                  />
                </div>
              </div>

              {!collapsed ? (
                <div className="space-y-1 p-2">
                  {section.pages.map((page) =>
                    renderPage(page, activeSurface),
                  )}
                </div>
              ) : null}
            </section>
          );
        })}

        <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-[11px] leading-4 text-slate-500">
          <Dot className="mt-[-2px] h-4 w-4 shrink-0 text-orange-500" />
          <span>
            Turning a section off gates all of its pages without erasing
            individual page settings. Disabled pages remain visible in
            navigation and show the access message when opened. Always-on
            pages stay available to prevent account lockout.
          </span>
        </div>
      </div>
    </div>
  );
}
