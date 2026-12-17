'use client';

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSelector } from 'react-redux';
import { usePathname } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  AccessSnapshot,
  PageDecision,
  RouteResolution,
  Surface,
  VisibleSection,
  createStateLookup,
  getFlatPage,
  getPageDecision as resolvePageDecision,
  getVisibleNavigation,
  isPageAllowed,
  resolveRoute,
  surfaceForRole,
  type StateLookup,
} from '@mcommall/dashboard-access';
import { RootState } from '@/service/store/store';
import { DASHBOARD_ACCESS_EVENTS } from '@/service/api';
import { useGetDashboardAccess } from '@/service/dashboard-access/hooks';

export type DashboardAccessStatus =
  | 'unauthenticated'
  | 'unsupported'
  | 'loading'
  | 'error'
  | 'ready';

export interface RouteGate {
  resolution: RouteResolution | null;
  decision: PageDecision | null;
  pageLabel: string | null;
  sectionLabel: string | null;
}

export interface DashboardAccessContextValue {
  status: DashboardAccessStatus;
  surface: Surface | null;
  snapshot: AccessSnapshot | null;
  version: number | null;
  navigation: VisibleSection[];
  canAccessPage: (pageKey: string) => boolean;
  getPageDecision: (pageKey: string) => PageDecision | null;
  getRouteGate: (pathname: string) => RouteGate;
  refresh: () => Promise<void>;
  isRefetching: boolean;
  errorMessage: string | null;
}

const DashboardAccessContext = createContext<DashboardAccessContextValue | null>(
  null,
);

interface ForcedDenied {
  pageKey: string;
  pathname: string;
}

function resolvedPageKeyMatches(
  currentPageKey: string | undefined,
  deniedPageKey: string,
): boolean {
  return Boolean(currentPageKey) && currentPageKey === deniedPageKey;
}

export function DashboardAccessProvider({ children }: { children: ReactNode }) {
  const { accessToken, userId, userRole } = useSelector(
    (state: RootState) => state.auth,
  );
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const surface = surfaceForRole(userRole);
  const enabled = Boolean(accessToken && userId && surface);
  const query = useGetDashboardAccess(userId, userRole, enabled);
  const [forcedDenied, setForcedDenied] = useState<ForcedDenied | null>(null);

  const pathnameRef = useRef(pathname);
  const surfaceRef = useRef<Surface | null>(surface);
  pathnameRef.current = pathname;
  surfaceRef.current = surface;

  useEffect(() => {
    const handleDenied = (event: Event) => {
      const detail = (event as CustomEvent<{ pageKey?: string }>).detail;
      const deniedPageKey = detail?.pageKey;
      const currentSurface = surfaceRef.current;
      const currentPath = pathnameRef.current;
      const resolution = currentSurface
        ? resolveRoute(currentSurface, currentPath)
        : null;

      // A shared endpoint can be rejected for a page the user is not currently
      // viewing (e.g. a disabled Rewards widget on the always-on home page).
      // Only force-deny the current route when the rejected page is this route.
      if (!deniedPageKey || resolvedPageKeyMatches(resolution?.pageKey, deniedPageKey)) {
        setForcedDenied({
          pageKey: resolution?.pageKey ?? deniedPageKey ?? '__unknown__',
          pathname: currentPath,
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['dashboard-access'] });
    };
    window.addEventListener(DASHBOARD_ACCESS_EVENTS.DENIED, handleDenied);
    return () =>
      window.removeEventListener(DASHBOARD_ACCESS_EVENTS.DENIED, handleDenied);
  }, [queryClient]);

  // A forced denial only applies to the route where the API rejected access.
  useEffect(() => {
    setForcedDenied(null);
  }, [pathname]);

  // Revalidate moderately stale snapshots on client-side route changes.
  const previousPathRef = useRef(pathname);
  useEffect(() => {
    const changed = previousPathRef.current !== pathname;
    previousPathRef.current = pathname;
    if (
      changed &&
      enabled &&
      query.dataUpdatedAt &&
      Date.now() - query.dataUpdatedAt > 5_000
    ) {
      void query.refetch();
    }
  }, [pathname, enabled, query.dataUpdatedAt, query.refetch]);

  // Back/forward cache restores do not remount the provider; refresh policy.
  useEffect(() => {
    if (!enabled) return;
    const handlePageShow = () => {
      void query.refetch();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void query.refetch();
    };
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, query.refetch]);

  const rawData = query.data;
  const snapshot = useMemo<AccessSnapshot | null>(() => {
    if (!enabled || !rawData || !surface) return null;
    if (rawData.surface !== surface || !Array.isArray(rawData.states)) return null;
    return rawData;
  }, [enabled, rawData, surface]);

  const lookup = useMemo<StateLookup | null>(
    () => (snapshot ? createStateLookup(snapshot.states) : null),
    [snapshot],
  );

  const navigation = useMemo<VisibleSection[]>(() => {
    if (!surface || !lookup) return [];
    return getVisibleNavigation(surface, lookup);
  }, [surface, lookup]);

  const status: DashboardAccessStatus = useMemo(() => {
    if (!accessToken || !userId) return 'unauthenticated';
    if (!surface) return 'unsupported';
    if (snapshot) return 'ready';
    if (query.isError && !query.isPending) return 'error';
    return 'loading';
  }, [
    accessToken,
    userId,
    surface,
    snapshot,
    query.isError,
    query.isPending,
  ]);

  const getForcedDecision = useCallback(
    (pageKey: string, path: string): PageDecision | null => {
      if (!forcedDenied || forcedDenied.pageKey !== pageKey) return null;
      if (forcedDenied.pathname !== path) return null;
      const flat = surface ? getFlatPage(surface, pageKey) : null;
      return {
        allowed: false,
        pageKey,
        sectionKey: flat?.sectionKey ?? null,
        reason: 'PAGE_DISABLED',
        hiddenBy: [
          {
            type: 'page',
            key: pageKey,
            label: flat?.page.label ?? 'this page',
          },
        ],
      };
    },
    [forcedDenied, surface],
  );

  const canAccessPage = useCallback(
    (pageKey: string) => {
      if (!surface || !lookup) return false;
      const forced = getForcedDecision(pageKey, pathname);
      if (forced) return false;
      return isPageAllowed(surface, lookup, pageKey);
    },
    [surface, lookup, getForcedDecision, pathname],
  );

  const getPageDecision = useCallback(
    (pageKey: string): PageDecision | null => {
      if (!surface || !lookup) return null;
      const forced = getForcedDecision(pageKey, pathname);
      if (forced) return forced;
      return resolvePageDecision(surface, lookup, pageKey);
    },
    [surface, lookup, getForcedDecision, pathname],
  );

  const getRouteGate = useCallback(
    (targetPath: string): RouteGate => {
      if (!surface || !lookup) {
        return {
          resolution: null,
          decision: null,
          pageLabel: null,
          sectionLabel: null,
        };
      }
      const resolution = resolveRoute(surface, targetPath);
      if (!resolution) {
        return {
          resolution: null,
          decision: null,
          pageLabel: null,
          sectionLabel: null,
        };
      }
      const flat = getFlatPage(surface, resolution.pageKey);
      const decision =
        getForcedDecision(resolution.pageKey, targetPath) ??
        resolvePageDecision(surface, lookup, resolution.pageKey);
      return {
        resolution,
        decision,
        pageLabel: flat?.page.label ?? null,
        sectionLabel: flat?.sectionLabel ?? null,
      };
    },
    [surface, lookup, getForcedDecision],
  );

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      await query.refetch();
    } finally {
      setForcedDenied(null);
    }
  }, [enabled, query.refetch]);

  const value = useMemo<DashboardAccessContextValue>(
    () => ({
      status,
      surface,
      snapshot,
      version: snapshot?.version ?? null,
      navigation,
      canAccessPage,
      getPageDecision,
      getRouteGate,
      refresh,
      isRefetching: query.isFetching,
      errorMessage:
        query.isError && !snapshot
          ? (query.error as Error | null)?.message ||
            'Unable to verify dashboard access.'
          : null,
    }),
    [
      status,
      surface,
      snapshot,
      navigation,
      canAccessPage,
      getPageDecision,
      getRouteGate,
      refresh,
      query.isFetching,
      query.isError,
      query.error,
    ],
  );

  return (
    <DashboardAccessContext.Provider value={value}>
      {children}
    </DashboardAccessContext.Provider>
  );
}

export function useDashboardAccess(): DashboardAccessContextValue {
  const context = useContext(DashboardAccessContext);
  if (!context) {
    throw new Error(
      'useDashboardAccess must be used inside DashboardAccessProvider',
    );
  }
  return context;
}
