import { Injectable } from '@nestjs/common';
import { AccessPassGrant } from '../entities/access-pass-grant.entity';
import { AccessPassGrantsService } from './access-pass-grants.service';
import { daysRemaining } from '../utils/access-pass-date.util';
import { normalizeCapabilityConfiguration } from '../../../common/capability/capability-defaults';
import { CapabilityConfig } from '../../capability/interfaces/capability-config.interface';

export interface AccessPassView {
  id: string;
  planId: string | null;
  planName: string;
  source: string;
  status: string;
  startsAt: Date;
  expiresAt: Date;
  /** Set for "start after my plan ends" grants. */
  activationAfter: string | null;
  daysRemaining: number;
  features: string[];
  configuration: CapabilityConfig;
  disabledNavIds: string[];
  price: number;
  currency: string;
  codeId: string | null;
  transactionId: string | null;
  externalPlanId: string | null;
  centralPackageId: string | null;
}

@Injectable()
export class AccessPassEntitlementService {
  constructor(private readonly grants: AccessPassGrantsService) {}

  /** Latest-expiring active, unexpired pass — the effective fallback entitlement. */
  getEffectivePass(
    userId: string,
    now = new Date(),
  ): Promise<AccessPassGrant | null> {
    return this.grants.resolveEffectiveGrant(userId, now);
  }

  async getActivePasses(userId: string): Promise<AccessPassGrant[]> {
    return this.grants.findActiveGrants(userId);
  }

  async getMe(userId: string) {
    const passes = await this.grants.findActiveGrants(userId);
    if (passes.length === 0) {
      return {
        hasAccess: false,
        source: 'none' as const,
        pass: null,
        passes: [],
      };
    }

    // `findActiveGrants` orders by expiresAt DESC, so the first row is the
    // effective pass when no plan is active.
    return {
      hasAccess: true,
      source: 'access_pass' as const,
      pass: this.toView(passes[0]),
      passes: passes.map((grant) => this.toView(grant)),
    };
  }

  toView(grant: AccessPassGrant): AccessPassView {
    const configuration = normalizeCapabilityConfiguration(
      grant.configuration,
    );
    const disabledNavIds = configuration.disabledNavIds ?? [];
    const centralPackageId = grant.metadata?.centralPackageId
      ? String(grant.metadata.centralPackageId)
      : null;

    return {
      id: grant.id,
      planId: grant.planId,
      planName: grant.planName,
      source: grant.source,
      status: grant.status,
      startsAt: grant.startsAt,
      expiresAt: grant.expiresAt,
      activationAfter: grant.metadata?.activationAfter
        ? String(grant.metadata.activationAfter)
        : null,
      daysRemaining: daysRemaining(grant.expiresAt),
      features: grant.features ?? [],
      configuration,
      disabledNavIds,
      price: grant.price,
      currency: grant.currency,
      codeId: grant.codeId,
      transactionId: grant.transactionId,
      externalPlanId: grant.externalPlanId ?? null,
      centralPackageId,
    };
  }
}
