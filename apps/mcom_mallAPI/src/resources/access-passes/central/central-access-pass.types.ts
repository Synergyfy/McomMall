import { AccessPassPlan } from '../entities/access-pass-plan.entity';

/**
 * Shape of a platform package as returned by MCOM Central in the SSO token
 * exchange (`user.packages`) and the entitlement introspection endpoint.
 *
 * Only the fields the Mall needs for access-pass reconciliation are typed;
 * Central may add more and they are preserved in the grant metadata.
 */
export interface CentralPlatformPackage {
  id?: string | null;
  packageId?: string | null;
  platform?: string | null;
  platformName?: string | null;
  packageName?: string | null;
  planName?: string | null;
  externalPlanId?: string | null;
  planType?: string | null;
  status?: string | null;
  billingCycle?: string | null;
  expiresAt?: string | Date | null;
  limits?: Record<string, unknown> | null;
  source?: string | null;
  [key: string]: unknown;
}

export interface ResolvedCentralAccessPass {
  package: CentralPlatformPackage;
  plan: AccessPassPlan;
  packageId: string;
  transactionId: string;
  externalPlanId: string | null;
  expiresAt: Date;
  createdSnapshot: boolean;
}

export type CentralGrantOutcome =
  | 'granted'
  | 'extended'
  | 'unchanged'
  | 'satisfied_by_local'
  | 'skipped';

export interface CentralPassSyncEntry {
  planId: string;
  planName: string;
  source: 'central';
  status: 'active';
  externalPlanId: string | null;
  centralPackageId: string;
  expiresAt: string;
  quotas: Record<string, unknown>;
  limits: Record<string, unknown>;
  features: string[];
}

export interface CentralPassSyncResult {
  checked: boolean;
  checkedAt: string;
  reason?: string;
  applied: CentralPassSyncEntry[];
  revoked: number;
  satisfiedByLocal: number;
}

export interface ReconcileCentralPassesInput {
  localUserId: string;
  centralUserId?: string | null;
  entitlement?: Record<string, unknown> | null;
  packages?: CentralPlatformPackage[] | null;
  now?: Date;
}
