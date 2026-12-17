'use client';

import { useMemo } from 'react';
import { History, Loader2, RefreshCw } from 'lucide-react';
import {
  DASHBOARD_CATALOG,
  getCatalogIndex,
  type AccessChange,
} from '@mcommall/dashboard-access';
import { Button } from '@/components/ui/button';
import { useDashboardAccessAudit } from '@/service/dashboard-access/hooks';

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function AuditActivity() {
  const { data, isLoading, isError, refetch, isFetching } =
    useDashboardAccessAudit(10);
  const index = useMemo(() => getCatalogIndex(DASHBOARD_CATALOG), []);

  const labelFor = (change: AccessChange) => {
    if (change.type === 'section') {
      return index.sections[change.surface].get(change.key)?.section.label;
    }
    return index.pages[change.surface].get(change.key)?.page.label;
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <History className="h-4 w-4 text-orange-600" />
            Recent activity
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Every saved access change, who made it, and what it affected.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="h-8 gap-1.5 text-xs text-slate-500"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`}
          />
          Refresh
        </Button>
      </div>

      <div className="p-4">
        {isLoading ? (
          <div className="flex items-center gap-2 px-2 py-4 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-500" />
            Loading activity…
          </div>
        ) : isError ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
            <span>Could not load the activity log.</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              className="h-7 border-rose-200 bg-white text-xs text-rose-700"
            >
              Retry
            </Button>
          </div>
        ) : !data?.items?.length ? (
          <p className="px-2 py-4 text-xs text-slate-500">
            No access changes have been saved yet. Your first save will appear
            here.
          </p>
        ) : (
          <ol className="divide-y divide-slate-100">
            {data.items.map((entry) => {
              const hiddenCount =
                entry.summary?.surfaces?.business?.newlyHidden?.length +
                  entry.summary?.surfaces?.customer?.newlyHidden?.length || 0;
              const availableCount =
                entry.summary?.surfaces?.business?.newlyAvailable?.length +
                  entry.summary?.surfaces?.customer?.newlyAvailable?.length ||
                0;
              return (
                <li
                  key={entry.id}
                  className="flex flex-col gap-2 px-2 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                        v{entry.version}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        {entry.actorName || entry.actorEmail || 'Admin'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDate(entry.createdAt)}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {entry.changes.map((change) => {
                        const label = labelFor(change) ?? change.key;
                        return (
                          <span
                            key={`${change.surface}-${change.type}-${change.key}`}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              change.enabled
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {change.surface === 'business' ? 'Business' : 'Customer'}:
                            {' '}
                            {label} {change.enabled ? 'on' : 'off'}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <div className="shrink-0 text-[11px] text-slate-500 sm:text-right">
                    {hiddenCount > 0 ? (
                      <p className="text-rose-600">
                        {hiddenCount} page{hiddenCount === 1 ? '' : 's'} hidden
                      </p>
                    ) : null}
                    {availableCount > 0 ? (
                      <p className="text-emerald-600">
                        {availableCount} page
                        {availableCount === 1 ? '' : 's'} restored
                      </p>
                    ) : null}
                    {hiddenCount === 0 && availableCount === 0 ? (
                      <p>No immediate visibility change</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
