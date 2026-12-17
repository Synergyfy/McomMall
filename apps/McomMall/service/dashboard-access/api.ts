import axios from 'axios';
import api, { baseURL } from '@/service/api';
import type { AccessSnapshot } from '@mcommall/dashboard-access';

export async function getMyDashboardAccess(): Promise<AccessSnapshot> {
  const { data } = await api.get<AccessSnapshot>('/dashboard-access/me');
  return data;
}

/**
 * Preview verification is public and must bypass the authenticated request
 * interceptor (which may attempt a session refresh using unrelated cookies).
 */
export async function verifyPreviewToken(token: string): Promise<{
  ok: boolean;
  catalogVersion: string;
  expiresAt: number | null;
}> {
  const normalizedBase = baseURL.endsWith('/') ? baseURL : `${baseURL}/`;
  const { data } = await axios.post(
    `${normalizedBase}dashboard-access/preview/verify`,
    { token },
    { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
  );
  return data;
}
