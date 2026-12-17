import type {
  AccessChange,
  AdminAccessSnapshot,
  ImpactResult,
} from '@mcommall/dashboard-access';

export type {
  AccessChange,
  AdminAccessSnapshot,
  ImpactResult,
};

export interface PreviewAccessResponse {
  version: number;
  catalogVersion: string;
  impact: ImpactResult;
}

export interface ApplyAccessResponse extends AdminAccessSnapshot {
  impact: ImpactResult;
  changed: boolean;
}

export interface AuditEntry {
  id: string;
  version: number;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  catalogVersion: string;
  changes: AccessChange[];
  summary: ImpactResult;
  createdAt: string;
}

export interface AuditResponse {
  items: AuditEntry[];
  nextCursor: number | null;
}

export interface PreviewTokenResponse {
  token: string;
  expiresAt: number;
  catalogVersion: string;
}
