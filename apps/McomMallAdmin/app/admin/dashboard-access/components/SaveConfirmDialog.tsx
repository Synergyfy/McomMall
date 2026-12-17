'use client';

import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Building2,
  Loader2,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  DASHBOARD_CATALOG,
  getCatalogIndex,
  type AccessChange,
  type ImpactResult,
  type Surface,
  type SurfaceImpact,
} from '@mcommall/dashboard-access';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface SaveDialogError {
  message: string;
  code?: string | null;
  currentVersion?: number | null;
}

interface SaveConfirmDialogProps {
  open: boolean;
  impact: ImpactResult | null;
  changes: AccessChange[];
  saving: boolean;
  reloading: boolean;
  error: SaveDialogError | null;
  onCancel: () => void;
  onConfirm: () => void;
  onReloadConflict: () => void;
}

const SURFACE_META: Record<
  Surface,
  { label: string; icon: typeof Building2 }
> = {
  business: { label: 'Business dashboard', icon: Building2 },
  customer: { label: 'Customer dashboard', icon: Users },
};

export function SaveConfirmDialog({
  open,
  impact,
  changes,
  saving,
  reloading,
  error,
  onCancel,
  onConfirm,
  onReloadConflict,
}: SaveConfirmDialogProps) {
  const index = useMemo(() => getCatalogIndex(DASHBOARD_CATALOG), []);

  const labelFor = (change: AccessChange): string => {
    if (change.type === 'section') {
      return (
        index.sections[change.surface].get(change.key)?.section.label ??
        change.key
      );
    }
    return (
      index.pages[change.surface].get(change.key)?.page.label ?? change.key
    );
  };

  const hiddenTotal = impact
    ? impact.surfaces.business.newlyHidden.length +
      impact.surfaces.customer.newlyHidden.length
    : 0;
  const availableTotal = impact
    ? impact.surfaces.business.newlyAvailable.length +
      impact.surfaces.customer.newlyAvailable.length
    : 0;
  const hasVisibleChange = hiddenTotal + availableTotal > 0;

  const confirmLabel = saving
    ? 'Saving…'
    : hiddenTotal > 0 && availableTotal === 0
      ? `Turn off ${hiddenTotal} page${hiddenTotal === 1 ? '' : 's'} and save`
      : availableTotal > 0 && hiddenTotal === 0
        ? `Turn on ${availableTotal} page${availableTotal === 1 ? '' : 's'} and save`
        : hasVisibleChange
          ? 'Save changes'
          : 'Save settings';

  const renderSurfaceImpact = (
    surface: Surface,
    surfaceImpact: SurfaceImpact,
    surfaceChanges: AccessChange[],
  ) => {
    if (surfaceChanges.length === 0) return null;
    const meta = SURFACE_META[surface];
    const Icon = meta.icon;
    const { newlyHidden, newlyAvailable } = surfaceImpact;

    return (
      <section
        key={surface}
        className="rounded-2xl border border-slate-200 bg-white p-4"
        data-testid={`save-summary-${surface}`}
      >
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
            <Icon className="h-3.5 w-3.5" />
          </span>
          {meta.label}
        </h3>

        <ul className="mt-3 space-y-1.5">
          {surfaceChanges.map((change) => (
            <li
              key={`${change.type}-${change.key}`}
              className="flex items-start gap-2 text-xs leading-5 text-slate-600"
            >
              <span
                className={cn(
                  'mt-2 h-1.5 w-1.5 shrink-0 rounded-full',
                  change.enabled ? 'bg-emerald-500' : 'bg-rose-500',
                )}
              />
              <span>
                Turn {change.enabled ? 'on' : 'off'}{' '}
                <strong className="font-semibold text-slate-800">
                  {labelFor(change)}
                </strong>{' '}
                {change.type === 'section' ? 'section' : 'page'}
              </span>
            </li>
          ))}
        </ul>

        {newlyHidden.length > 0 || newlyAvailable.length > 0 ? (
          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
            {newlyHidden.length > 0 ? (
              <div className="rounded-xl bg-rose-50/70 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
                  <ArrowDownCircle className="h-3.5 w-3.5" />
                  {newlyHidden.length} page
                  {newlyHidden.length === 1 ? '' : 's'} will become
                  inaccessible
                </p>
                <p className="mt-1 text-xs leading-5 text-rose-700/85">
                  {newlyHidden.map((page) => page.label).join(', ')}
                </p>
              </div>
            ) : null}
            {newlyAvailable.length > 0 ? (
              <div className="rounded-xl bg-emerald-50/70 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <ArrowUpCircle className="h-3.5 w-3.5" />
                  {newlyAvailable.length} page
                  {newlyAvailable.length === 1 ? '' : 's'} will become
                  available again
                </p>
                <p className="mt-1 text-xs leading-5 text-emerald-700/85">
                  {newlyAvailable.map((page) => page.label).join(', ')}
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800">
            No page visibility changes immediately. This setting will apply
            when the parent section or page is turned back on.
          </p>
        )}
      </section>
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !saving && !reloading) onCancel();
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-2xl border-0 p-0 shadow-2xl">
        <div className="border-b border-slate-100 px-6 py-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                <ShieldAlert className="h-4 w-4" />
              </span>
              Review changes
            </DialogTitle>
            <DialogDescription className="pt-1 text-sm leading-6 text-slate-600">
              Check the effect of these changes before publishing them to real
              dashboard users.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-3 px-6 py-5">
          {impact ? (
            <>
              {(['business', 'customer'] as const).map((surface) =>
                renderSurfaceImpact(
                  surface,
                  impact.surfaces[surface],
                  changes.filter((change) => change.surface === surface),
                ),
              )}
              {!hasVisibleChange ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    These switches are saved, but no user-visible page changes
                    happen right now.
                  </span>
                </div>
              ) : null}

              <div className="rounded-2xl border border-orange-100 bg-orange-50/50 px-4 py-3.5 text-xs leading-5 text-slate-600">
                <p className="font-bold text-slate-800">
                  What happens when you save
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>
                    Changes take effect immediately for affected accounts and
                    are recorded in the activity log.
                  </li>
                  <li>
                    Disabled pages stay visible in the dashboard menu. Opening
                    one by URL, or being on it when it is turned off, shows
                    the “You can&apos;t access this page for now” screen with a
                    Contact Account Manager button; unsaved work on that page
                    may be lost.
                  </li>
                  <li>
                    Pages turned back on remain subject to each user&apos;s
                    plan and permissions. Pages individually switched off
                    inside a disabled section stay off when that section is
                    turned back on.
                  </li>
                </ul>
              </div>
            </>
          ) : null}

          {error ? (
            <div
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-5 text-rose-800"
              role="alert"
              data-testid="save-confirm-error"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    {error.code === 'DASHBOARD_ACCESS_CONFLICT' ||
                    error.code === 'DASHBOARD_ACCESS_CATALOG_CHANGED'
                      ? 'Settings changed before you saved'
                      : 'Changes were not saved'}
                  </p>
                  <p className="mt-1">{error.message}</p>
                  {error.code === 'DASHBOARD_ACCESS_CONFLICT' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onReloadConflict}
                      disabled={reloading || saving}
                      className="mt-2.5 h-8 rounded-lg border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      {reloading ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : null}
                      Reload latest &amp; review my changes
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={saving || reloading}
            className="h-10 rounded-xl border-slate-200 px-4 font-semibold"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={saving || reloading || !impact}
            data-testid="save-confirm-button"
            className={cn(
              'h-10 rounded-xl px-4 font-semibold text-white shadow-md',
              hiddenTotal > 0 && availableTotal === 0
                ? 'bg-rose-600 shadow-rose-600/20 hover:bg-rose-700'
                : 'bg-orange-500 shadow-orange-500/20 hover:bg-orange-600',
            )}
          >
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
