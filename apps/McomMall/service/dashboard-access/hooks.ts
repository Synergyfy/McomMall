'use client';

import { useQuery } from '@tanstack/react-query';
import { surfaceForRole } from '@mcommall/dashboard-access';
import { getMyDashboardAccess } from './api';

export const dashboardAccessQueryKey = (
  userId: string | null | undefined,
  role: string | null | undefined,
) => ['dashboard-access', userId ?? 'anonymous', surfaceForRole(role) ?? String(role ?? 'none')] as const;

export function useGetDashboardAccess(
  userId: string | null | undefined,
  role: string | null | undefined,
  enabled = true,
) {
  const surface = surfaceForRole(role);
  return useQuery({
    queryKey: dashboardAccessQueryKey(userId, role),
    queryFn: getMyDashboardAccess,
    enabled: enabled && Boolean(userId) && Boolean(surface),
    staleTime: 10_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });
}
