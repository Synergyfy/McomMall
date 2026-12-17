/**
 * MCOM Central `PlatformEntitlement` contract (protocol version 2026-10-01).
 *
 * Mall treats `access.hasAccess` as the authoritative decision and uses
 * `plan`/`trialContext` for provisioning. `targetPlatform` is scoped to the
 * `client_id` used during SSO.
 */
export interface PlatformEntitlement {
  version: string;
  targetPlatform: {
    clientId: string | null;
    platformSlug: string | null;
    name: string | null;
  };
  access: {
    hasAccess: boolean;
    accessType:
      | 'PAID_MEMBERSHIP'
      | 'DIRECT_PACKAGE'
      | 'TRIAL_PROGRAMME'
      | 'NONE';
    reason?: string;
    upgradeUrl: string;
  };
  plan: {
    planId: string;
    planName: string;
    source: 'membership' | 'direct' | 'trial';
    status: string;
    billingCycle?: string | null;
    expiresAt?: string | null;
    quotas: Record<string, unknown>;
    limits: Record<string, unknown>;
    features: string[];
  } | null;
  membershipContext: {
    membershipPlanName: string | null;
    membershipLevel: string;
    membershipStatus: string;
    isIncludedInMembership: boolean;
  };
  trialContext: {
    isInTrial: boolean;
    hasPaidVerificationFee: boolean;
    trialExpiresAt: string | null;
    daysRemaining: number;
    programmeTasks: Array<{
      taskId: string;
      title: string;
      description: string;
      deadlineDays: number;
      status: string;
    }>;
  };
}
