'use client';

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  Menu,
  Monitor,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  CATALOG_VERSION,
  SURFACES,
  createStateLookup,
  getFlatPage,
  getPageDecision,
  getVisibleNavigation,
  resolveRoute,
  type AccessState,
  type Surface,
} from '@mcommall/dashboard-access';
import { verifyPreviewToken } from '@/service/dashboard-access/api';
import { DashboardSidebarNav } from '@/components/dashboard-access/DashboardSidebarNav';
import {
  BusinessBottomNavView,
  CustomerBottomNavView,
} from '@/components/dashboard-access/DashboardBottomNavs';
import { AccessDenied } from '@/components/dashboard-access/AccessDenied';
import { getDashboardNavIcon } from '@/components/dashboard-access/nav-icons';

const DEFAULT_ADMIN_ORIGINS = [
  'http://localhost:3002',
  'http://127.0.0.1:3002',
  'https://mall-admin.centralhubsolution.com',
];

function getAllowedAdminOrigins(): string[] {
  const fromEnv = (process.env.NEXT_PUBLIC_ADMIN_APP_URLS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ADMIN_ORIGINS, ...fromEnv]));
}

function sanitizeStates(input: unknown): AccessState[] | null {
  if (!Array.isArray(input)) return null;
  const rows: AccessState[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') return null;
    const row = item as Record<string, unknown>;
    if (
      !SURFACES.includes(row.surface as Surface) ||
      (row.type !== 'section' && row.type !== 'page') ||
      typeof row.key !== 'string' ||
      !row.key ||
      typeof row.enabled !== 'boolean'
    ) {
      return null;
    }
    rows.push({
      surface: row.surface as Surface,
      type: row.type,
      key: row.key,
      enabled: row.enabled,
    });
  }
  return rows;
}

type VerificationState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'verified' };

interface DraftMessage {
  type: 'dashboard-access-draft';
  surface: Surface;
  states: unknown;
  viewport?: 'desktop' | 'mobile';
  requestId?: string;
}

export default function DashboardPreviewPage() {
  const [verification, setVerification] = useState<VerificationState>({
    status: 'loading',
  });
  const [surface, setSurface] = useState<Surface>('business');
  const [states, setStates] = useState<AccessState[]>([]);
  const [currentPath, setCurrentPath] = useState('/dashboard');
  const [urlInput, setUrlInput] = useState('/dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>(
    'desktop',
  );
  const startedRef = useRef(false);
  const parentOriginRef = useRef<string | null>(null);

  // Verify the preview token once. It is read from the URL fragment, removed
  // from history, and never used against any real dashboard data endpoint.
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const rawHash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(rawHash);
    const token = params.get('token');
    if (token) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`,
      );
    }

    if (!token) {
      setVerification({
        status: 'error',
        message:
          'Open the simulator from the admin Dashboard Access page to start a preview session.',
      });
      return;
    }

    verifyPreviewToken(token)
      .then((result) => {
        if (!result?.ok) throw new Error('Preview verification failed.');
        setVerification({ status: 'verified' });
      })
      .catch((error: unknown) => {
        const message =
          (error as { response?: { data?: { message?: string } } })?.response
            ?.data?.message ||
          (error instanceof Error ? error.message : null) ||
          'Preview session expired or invalid. Reopen the preview.';
        setVerification({ status: 'error', message });
      });
  }, []);

  useEffect(() => {
    if (verification.status !== 'verified') return;
    const allowedOrigins = getAllowedAdminOrigins();

    const handleMessage = (event: MessageEvent) => {
      if (!allowedOrigins.includes(event.origin)) return;
      const data = event.data as DraftMessage | null;
      if (!data || data.type !== 'dashboard-access-draft') return;
      if (!SURFACES.includes(data.surface)) return;
      const parsed = sanitizeStates(data.states);
      if (!parsed) return;
      parentOriginRef.current = event.origin;
      setSurface(data.surface);
      setStates(parsed);
      if (data.viewport === 'desktop' || data.viewport === 'mobile') {
        setPreviewViewport(data.viewport);
      }
      setHasDraft(true);
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [verification.status]);

  // The parent may attach this listener after the iframe's load event, so
  // announce readiness once verified and repeat only when the parent asks.
  useEffect(() => {
    if (verification.status !== 'verified') return;
    const announce = () => {
      if (window.parent === window) return;
      window.parent.postMessage(
        {
          type: 'dashboard-access-preview-ready',
          catalogVersion: CATALOG_VERSION,
        },
        '*',
      );
    };
    const handleInit = (event: MessageEvent) => {
      if (!getAllowedAdminOrigins().includes(event.origin)) return;
      if (event.data?.type !== 'dashboard-access-preview-init') return;
      parentOriginRef.current = event.origin;
      announce();
    };
    announce();
    window.addEventListener('message', handleInit);
    return () => window.removeEventListener('message', handleInit);
  }, [verification.status]);

  const lookup = useMemo(() => createStateLookup(states), [states]);
  const navigation = useMemo(
    () => getVisibleNavigation(surface, lookup),
    [surface, lookup],
  );
  const canAccessPage = useCallback(
    (pageKey: string) => getPageDecision(surface, lookup, pageKey).allowed,
    [surface, lookup],
  );

  const navigate = useCallback((href: string) => {
    setCurrentPath(href || '/dashboard');
    setUrlInput(href || '/dashboard');
    setMobileNavOpen(false);
  }, []);

  const handleUrlSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed.startsWith('/')) return;
    navigate(trimmed);
  };

  const resolution = useMemo(
    () => resolveRoute(surface, currentPath),
    [surface, currentPath],
  );
  const decision = useMemo(
    () =>
      resolution
        ? getPageDecision(surface, lookup, resolution.pageKey)
        : null,
    [surface, lookup, resolution],
  );
  const pageFlat = resolution
    ? getFlatPage(surface, resolution.pageKey)
    : null;
  const pageDef = pageFlat?.page ?? null;
  const PageIcon = pageDef ? getDashboardNavIcon(pageDef.icon) : null;

  if (verification.status === 'loading') {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#f6f6f6]">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
          Preparing dashboard preview…
        </div>
      </div>
    );
  }

  if (verification.status === 'error') {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#f6f6f6] p-6">
        <div className="w-full max-w-md rounded-3xl border border-orange-100 bg-white p-8 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 text-orange-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">
            Preview unavailable
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {verification.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
          >
            <RefreshCw className="h-4 w-4" />
            Reload preview
          </button>
        </div>
      </div>
    );
  }

  const isDesktopPreview = previewViewport === 'desktop';

  const sidebarNav = (
    <div className="flex h-full flex-col">
      <div className="mb-5 flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-500">
          <span className="text-sm font-bold text-white">M</span>
        </div>
        <div className="flex flex-col">
          <span className="text-xl font-semibold leading-tight text-slate-900">
            McomMall
          </span>
          <span className="self-start rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase text-orange-700">
            {surface === 'business' ? 'Business' : 'Customer'}
          </span>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5 hide-scrollbar">
        <DashboardSidebarNav
          navigation={navigation}
          activePath={currentPath}
          onNavigate={navigate}
          preview
        />
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col overflow-hidden bg-[#f6f6f6] text-slate-900"
      data-testid="dashboard-preview-shell"
      data-preview-surface={surface}
      data-preview-path={currentPath}
    >
      {/* Preview toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-950 px-3 py-2 text-white sm:flex-nowrap">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-orange-500/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-orange-300">
          <Monitor className="h-3 w-3" />
          Live preview
        </span>
        <form
          onSubmit={handleUrlSubmit}
          className="flex min-w-0 flex-1 items-center gap-1.5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/10 px-3 py-1.5 focus-within:border-orange-400">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <label htmlFor="preview-url" className="sr-only">
              Simulate direct URL navigation
            </label>
            <input
              id="preview-url"
              value={urlInput}
              onChange={(event) => setUrlInput(event.target.value)}
              placeholder="/dashboard/my-bookings"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent font-mono text-xs text-white outline-none placeholder:text-slate-500"
            />
          </div>
          <button
            type="submit"
            className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            Go
          </button>
        </form>
        <span className="hidden shrink-0 text-[10px] font-medium text-slate-400 lg:inline">
          No real data · Preview only
        </span>
      </div>

      {!hasDraft ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
            Waiting for the admin preview draft…
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          {/* Desktop sidebar — driven by the admin viewport selector so the
              simulation is accurate even when the admin iframe is narrow. */}
          {isDesktopPreview ? (
            <aside className="w-[16.5rem] shrink-0 p-3">
              <div className="h-full overflow-hidden rounded-2xl bg-gray-100 p-3">
                {sidebarNav}
              </div>
            </aside>
          ) : null}

          {/* Mobile sidebar drawer */}
          {!isDesktopPreview && mobileNavOpen ? (
            <div
              className="fixed inset-0 z-50"
              onClick={() => setMobileNavOpen(false)}
            >
              <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" />
              <div
                className="absolute inset-y-0 left-0 flex w-[19rem] max-w-[86vw] flex-col bg-gray-100 p-5 shadow-2xl"
                onClick={(event) => event.stopPropagation()}
              >
                {sidebarNav}
              </div>
            </div>
          ) : null}

          {/* Main column */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4 shadow-sm">
              <div className="flex items-center gap-2">
                {!isDesktopPreview ? (
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(true)}
                    aria-label="Open preview navigation"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-700 hover:bg-gray-100"
                  >
                    <Menu className="h-5 w-5" />
                  </button>
                ) : null}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {pageDef?.label ?? 'Dashboard'}
                  </p>
                  <p className="truncate font-mono text-[10px] text-slate-400">
                    {currentPath}
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-orange-700">
                Simulated {surface} view
              </span>
            </header>

            <main className="min-h-0 flex-1 overflow-y-auto">
              <div className="p-4 pb-24 sm:p-6 md:pb-6">
                {decision?.allowed && pageDef ? (
                  <div
                    className="space-y-5"
                    data-testid="dashboard-preview-page"
                    data-page-key={pageDef.key}
                  >
                    <div className="flex items-center gap-3">
                      {PageIcon ? (
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
                          <PageIcon className="h-5 w-5" />
                        </div>
                      ) : null}
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-orange-600">
                          Preview page
                        </p>
                        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                          {pageDef.label}
                        </h1>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-orange-100 bg-gradient-to-r from-orange-50 via-white to-white p-5">
                      <p className="text-sm font-semibold text-slate-800">
                        This page is visible for {surface} accounts.
                      </p>
                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        In the real dashboard,{' '}
                        <span className="font-mono text-xs text-slate-700">
                          {currentPath}
                        </span>{' '}
                        loads its normal content here. The preview shows a safe
                        placeholder and never loads account data.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {[0, 1, 2].map((item) => (
                        <div
                          key={item}
                          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
                        >
                          <div className="h-3 w-20 animate-pulse rounded bg-slate-200" />
                          <div className="mt-3 h-7 w-28 animate-pulse rounded bg-slate-100" />
                          <div className="mt-5 h-2.5 w-full animate-pulse rounded bg-slate-100" />
                          <div className="mt-2 h-2.5 w-2/3 animate-pulse rounded bg-slate-100" />
                        </div>
                      ))}
                    </div>

                    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                      <div className="mb-4 flex items-center justify-between">
                        <div className="h-3.5 w-32 animate-pulse rounded bg-slate-200" />
                        <ExternalLink className="h-4 w-4 text-slate-300" />
                      </div>
                      <div className="space-y-3">
                        {[0, 1, 2, 3].map((row) => (
                          <div
                            key={row}
                            className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"
                          >
                            <div className="h-9 w-9 shrink-0 animate-pulse rounded-xl bg-slate-100" />
                            <div className="flex-1 space-y-2">
                              <div className="h-2.5 w-1/2 animate-pulse rounded bg-slate-100" />
                              <div className="h-2 w-1/3 animate-pulse rounded bg-slate-50" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <AccessDenied
                    variant={resolution ? 'disabled' : 'unavailable'}
                    pageLabel={pageDef?.label ?? null}
                    surface={surface}
                    onBack={() => navigate('/dashboard')}
                    preview
                  />
                )}
              </div>
            </main>

            {/* Mobile bottom nav only when the admin selects Mobile view. */}
            {!isDesktopPreview ? (
              surface === 'business' ? (
                <BusinessBottomNavView
                  activePath={currentPath}
                  canAccessPage={canAccessPage}
                  onNavigate={navigate}
                  onMore={() => setMobileNavOpen(true)}
                />
              ) : (
                <CustomerBottomNavView
                  activePath={currentPath}
                  canAccessPage={canAccessPage}
                  onNavigate={navigate}
                />
              )
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
