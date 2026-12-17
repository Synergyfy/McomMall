'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CATALOG_VERSION,
  diffStates,
  stateRowId,
  type AccessChange,
  type AccessState,
  type EntityType,
  type ImpactResult,
  type Surface,
} from '@mcommall/dashboard-access';
import { Button } from '@/components/ui/button';
import { AccessEditor } from './components/AccessEditor';
import { AccessSimulator } from './components/AccessSimulator';
import {
  SaveConfirmDialog,
  type SaveDialogError,
} from './components/SaveConfirmDialog';
import { AuditActivity } from './components/AuditActivity';
import {
  useApplyDashboardAccess,
  useGetAdminDashboardAccess,
  usePreviewDashboardAccess,
} from '@/service/dashboard-access/hooks';

interface ReviewDialogState {
  impact: ImpactResult;
  changes: AccessChange[];
  versionAtPreview: number;
}

function extractApiError(error: unknown): SaveDialogError {
  const axiosError = error as {
    message?: string;
    response?: {
      data?: {
        message?: string;
        code?: string | null;
        details?: { currentVersion?: number };
      };
    };
  };
  const data = axiosError?.response?.data;
  return {
    message:
      data?.message ||
      axiosError?.message ||
      'Something went wrong. Please try again.',
    code: data?.code ?? null,
    currentVersion: data?.details?.currentVersion ?? null,
  };
}

function formatUpdatedAt(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export default function DashboardAccessPage() {
  const {
    data: snapshot,
    isLoading,
    isError,
    error: loadError,
    refetch,
    isFetching,
  } = useGetAdminDashboardAccess();
  const previewMutation = usePreviewDashboardAccess();
  const applyMutation = useApplyDashboardAccess();

  const [activeSurface, setActiveSurface] = useState<Surface>('business');
  const [baseline, setBaseline] = useState<AccessState[] | null>(null);
  const [draft, setDraft] = useState<AccessState[] | null>(null);
  const [draftBaseVersion, setDraftBaseVersion] = useState<number | null>(null);
  const [staleVersion, setStaleVersion] = useState<number | null>(null);
  const [review, setReview] = useState<ReviewDialogState | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saveError, setSaveError] = useState<SaveDialogError | null>(null);
  const [reloading, setReloading] = useState(false);

  const catalogMismatch = Boolean(
    snapshot && snapshot.catalogVersion !== CATALOG_VERSION,
  );

  // Initialise the draft and reconcile background refreshes without ever
  // silently discarding unsaved local edits.
  useEffect(() => {
    if (!snapshot) return;
    if (!baseline) {
      setBaseline(snapshot.states);
      setDraft(snapshot.states);
      setDraftBaseVersion(snapshot.version);
      setStaleVersion(null);
      return;
    }
    if (snapshot.version === draftBaseVersion) return;
    const dirtyNow =
      draft !== null && diffStates(baseline, draft).length > 0;
    if (!dirtyNow) {
      setBaseline(snapshot.states);
      setDraft(snapshot.states);
      setDraftBaseVersion(snapshot.version);
      setStaleVersion(null);
    } else {
      setStaleVersion(snapshot.version);
    }
    // Deliberately keyed on the snapshot version; draft is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot]);

  const changes = useMemo<AccessChange[]>(
    () => (baseline && draft ? diffStates(baseline, draft) : []),
    [baseline, draft],
  );
  const isDirty = changes.length > 0;
  const hasStaleVersion = staleVersion !== null && staleVersion !== draftBaseVersion;

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const handleToggle = useCallback(
    (surface: Surface, type: EntityType, key: string, enabled: boolean) => {
      setDraft((previous) => {
        if (!previous) return previous;
        const id = stateRowId(surface, type, key);
        let found = false;
        const next = previous.map((row) => {
          if (stateRowId(row.surface, row.type, row.key) !== id) return row;
          found = true;
          return { ...row, enabled };
        });
        if (!found) next.push({ surface, type, key, enabled });
        return next;
      });
    },
    [],
  );

  const handleReset = () => {
    if (!baseline) return;
    setDraft(baseline.map((row) => ({ ...row })));
    setSaveError(null);
    toast.message('Draft reset to the live settings.');
  };

  const reloadLatest = useCallback(async (keepDraft: boolean) => {
    setReloading(true);
    try {
      const result = await refetch();
      const latest = result.data;
      if (!latest) {
        toast.error('Could not load the latest settings.');
        return;
      }
      setBaseline(latest.states);
      setDraftBaseVersion(latest.version);
      setStaleVersion(null);
      if (!keepDraft) setDraft(latest.states);
    } finally {
      setReloading(false);
    }
  }, [refetch]);

  const handleReview = async () => {
    if (!baseline || !draft || changes.length === 0 || hasStaleVersion) return;
    setSaveError(null);
    try {
      const response = await previewMutation.mutateAsync({
        catalogVersion: CATALOG_VERSION,
        changes,
      });
      setReview({
        impact: response.impact,
        changes,
        versionAtPreview: response.version,
      });
      setDialogOpen(true);
    } catch (error) {
      const parsed = extractApiError(error);
      toast.error(parsed.message);
    }
  };

  const handleCancelReview = () => {
    if (applyMutation.isPending || reloading) return;
    setDialogOpen(false);
    setReview(null);
    setSaveError(null);
  };

  const handleConfirmSave = async () => {
    if (!review) return;
    setSaveError(null);
    try {
      const response = await applyMutation.mutateAsync({
        expectedVersion: review.versionAtPreview,
        catalogVersion: CATALOG_VERSION,
        changes: review.changes,
      });
      setBaseline(response.states);
      setDraft(response.states);
      setDraftBaseVersion(response.version);
      setStaleVersion(null);
      setDialogOpen(false);
      setReview(null);
      toast.success(
        response.changed
          ? 'Dashboard access updated — changes are live now.'
          : 'No settings differed from the live configuration.',
        { icon: <CheckCircle2 className="h-4 w-4 text-emerald-500" /> },
      );
    } catch (error) {
      setSaveError(extractApiError(error));
    }
  };

  const handleReloadConflict = async () => {
    if (saveError?.code === 'DASHBOARD_ACCESS_CATALOG_CHANGED') {
      window.location.reload();
      return;
    }
    await reloadLatest(true);
    setDialogOpen(false);
    setReview(null);
    setSaveError(null);
    toast.message(
      'Latest settings loaded. Your draft is preserved — review it against the new version.',
    );
  };

  if (isLoading && !snapshot) {
    return (
      <div className="space-y-5" data-testid="dashboard-access-loading">
        <div className="h-9 w-72 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-slate-100" />
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="h-[620px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-[620px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (isError || !snapshot) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <div className="w-full max-w-md rounded-2xl border border-rose-100 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="text-base font-bold text-slate-900">
            Could not load dashboard access settings
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {(loadError as Error)?.message ||
              'An unexpected error occurred while loading the configuration.'}
          </p>
          <Button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="mt-5 rounded-xl bg-orange-500 font-semibold text-white hover:bg-orange-600"
          >
            {isFetching ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (catalogMismatch) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <div className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="text-base font-bold text-slate-900">
            This admin page needs to be reloaded
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            The navigation catalogue on the server differs from this page
            build. Reload to get the matching catalogue before editing access
            settings.
          </p>
          <p className="mt-2 font-mono text-[11px] text-slate-400">
            Page: {CATALOG_VERSION} · Server: {snapshot.catalogVersion}
          </p>
          <Button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-xl bg-orange-500 font-semibold text-white hover:bg-orange-600"
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Reload page
          </Button>
        </div>
      </div>
    );
  }

  const editorReady = baseline !== null && draft !== null && draftBaseVersion !== null;
  const updatedAt = formatUpdatedAt(snapshot.updatedAt);
  const updatedBy =
    snapshot.updatedBy?.name || snapshot.updatedBy?.email || null;
  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Dashboard Access
            </h1>
          </div>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            Choose which pages and navigation sections customer and business
            accounts can see and use. Preview each change on the right, then
            review the exact impact before saving.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Live configuration v{snapshot.version}
            </span>
            {updatedAt ? (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3 w-3" />
                Updated {updatedAt}
                {updatedBy ? ` by ${updatedBy}` : ''}
              </span>
            ) : (
              <span>All pages are currently enabled by default.</span>
            )}
            <span className="font-mono text-slate-400">
              {snapshot.catalogVersion}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleReset}
            disabled={!isDirty || !editorReady || applyMutation.isPending}
            data-testid="dashboard-access-reset"
            className="h-10 rounded-xl border-slate-200 font-semibold text-slate-700"
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            Reset draft
          </Button>
          <Button
            type="button"
            onClick={() => void handleReview()}
            disabled={
              !isDirty ||
              !editorReady ||
              hasStaleVersion ||
              previewMutation.isPending ||
              applyMutation.isPending
            }
            data-testid="dashboard-access-review"
            className="h-10 rounded-xl bg-orange-500 px-5 font-semibold text-white shadow-md shadow-orange-500/20 hover:bg-orange-600"
          >
            {previewMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Review &amp; Save
            {isDirty ? (
              <span className="ml-2 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold">
                {changes.length}
              </span>
            ) : null}
          </Button>
        </div>
      </div>

      {hasStaleVersion ? (
        <div
          className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
          role="status"
          data-testid="dashboard-access-stale-banner"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p className="text-xs leading-5 sm:text-sm">
              Another admin saved settings (now v{staleVersion}). Your unsaved
              draft is still here. Reload the latest baseline and review your
              changes again before saving.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void reloadLatest(true)}
            disabled={reloading}
            className="h-8 shrink-0 rounded-lg border-amber-300 bg-white text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            {reloading ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            )}
            Reload latest
          </Button>
        </div>
      ) : null}

      {editorReady ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,0.92fr)_minmax(0,1.28fr)]">
          <div className="flex h-[min(780px,calc(100vh-12.5rem))] min-h-[620px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <AccessEditor
              draft={draft}
              baselineStates={baseline}
              activeSurface={activeSurface}
              onSurfaceChange={setActiveSurface}
              onToggle={handleToggle}
            />
          </div>
          <div className="flex h-[min(780px,calc(100vh-12.5rem))] min-h-[620px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <AccessSimulator surface={activeSurface} draft={draft} />
          </div>
        </div>
      ) : (
        <div className="h-[620px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
      )}

      <AuditActivity />

      <SaveConfirmDialog
        open={dialogOpen}
        impact={review?.impact ?? null}
        changes={review?.changes ?? []}
        saving={applyMutation.isPending}
        reloading={reloading}
        error={saveError}
        onCancel={handleCancelReview}
        onConfirm={() => void handleConfirmSave()}
        onReloadConflict={() => void handleReloadConflict()}
      />
    </div>
  );
}
