import api from '@/service/api';
import type {
  AccessChange,
  AdminAccessSnapshot,
  ApplyAccessResponse,
  AuditResponse,
  PreviewAccessResponse,
  PreviewTokenResponse,
} from './types';

export async function getAdminDashboardAccess(): Promise<AdminAccessSnapshot> {
  const { data } = await api.get<AdminAccessSnapshot>('/admin/dashboard-access');
  return data;
}

export async function previewDashboardAccess(payload: {
  catalogVersion: string;
  changes: AccessChange[];
}): Promise<PreviewAccessResponse> {
  const { data } = await api.post<PreviewAccessResponse>(
    '/admin/dashboard-access/preview',
    payload,
  );
  return data;
}

export async function applyDashboardAccess(payload: {
  expectedVersion: number;
  catalogVersion: string;
  changes: AccessChange[];
}): Promise<ApplyAccessResponse> {
  const { data } = await api.put<ApplyAccessResponse>(
    '/admin/dashboard-access',
    payload,
  );
  return data;
}

export async function getDashboardAccessAudit(
  limit = 10,
  before?: number | null,
): Promise<AuditResponse> {
  const { data } = await api.get<AuditResponse>('/admin/dashboard-access/audit', {
    params: { limit, ...(before ? { before } : {}) },
  });
  return data;
}

export async function createDashboardPreviewToken(): Promise<PreviewTokenResponse> {
  const { data } = await api.post<PreviewTokenResponse>(
    '/admin/dashboard-access/preview-token',
  );
  return data;
}
