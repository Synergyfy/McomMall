'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  applyDashboardAccess,
  createDashboardPreviewToken,
  getAdminDashboardAccess,
  getDashboardAccessAudit,
  previewDashboardAccess,
} from './api';

export const adminDashboardAccessQueryKey = ['admin-dashboard-access'] as const;

export function useGetAdminDashboardAccess() {
  return useQuery({
    queryKey: adminDashboardAccessQueryKey,
    queryFn: getAdminDashboardAccess,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function useDashboardAccessAudit(limit = 10) {
  return useQuery({
    queryKey: ['admin-dashboard-access-audit', limit],
    queryFn: () => getDashboardAccessAudit(limit),
    staleTime: 5_000,
    retry: 1,
  });
}

export function usePreviewDashboardAccess() {
  return useMutation({
    mutationFn: previewDashboardAccess,
  });
}

export function useApplyDashboardAccess() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: applyDashboardAccess,
    onSuccess: (data) => {
      queryClient.setQueryData(adminDashboardAccessQueryKey, {
        version: data.version,
        catalogVersion: data.catalogVersion,
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy,
        states: data.states,
      });
      void queryClient.invalidateQueries({
        queryKey: ['admin-dashboard-access-audit'],
      });
    },
  });
}

export function useCreatePreviewToken() {
  return useMutation({
    mutationFn: createDashboardPreviewToken,
  });
}
