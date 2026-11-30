import { Injectable, Logger } from '@nestjs/common';
import { McomCentralService } from '../../sso/mcom-central.service';
import { AccessPassGrantsService } from '../services/access-pass-grants.service';
import { CentralAccessPassMapper } from './central-access-pass.mapper';
import {
  CentralPassSyncEntry,
  CentralPassSyncResult,
  ReconcileCentralPassesInput,
} from './central-access-pass.types';

const DEFAULT_TTL_MS = 5 * 60 * 1000;

/**
 * Reconciles the MCOM Mall access passes a business holds on MCOM Central into
 * the local access-pass grant ledger.
 *
 * Central is the source of truth. This service only projects Central's active
 * `planType=ACCESS` packages into the local schema so the existing capability,
 * navigation and subscription checks can enforce the pass. It never touches a
 * locally purchased/code/admin grant for the same plan.
 */
@Injectable()
export class CentralAccessPassSyncService {
  private readonly logger = new Logger(CentralAccessPassSyncService.name);
  private readonly cache = new Map<
    string,
    { checkedAt: number; result: CentralPassSyncResult }
  >();

  private readonly ttlMs = (() => {
    const configured = Number(
      process.env.CENTRAL_ACCESS_PASS_SYNC_TTL_MS ?? DEFAULT_TTL_MS,
    );
    return Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_TTL_MS;
  })();

  constructor(
    private readonly central: McomCentralService,
    private readonly mapper: CentralAccessPassMapper,
    private readonly grants: AccessPassGrantsService,
  ) {}

  /**
   * Pulls the live entitlement snapshot from Central and reconciles it.
   * Results are cached briefly so guard/UI calls do not hammer Central.
   */
  async reconcileForUser(input: {
    localUserId: string;
    centralUserId?: string | null;
    force?: boolean;
  }): Promise<CentralPassSyncResult> {
    const key = input.centralUserId || input.localUserId;
    const cached = this.cache.get(key);
    if (!input.force && cached && Date.now() - cached.checkedAt < this.ttlMs) {
      return cached.result;
    }

    const snapshot = await this.central.getEntitlementSnapshot(
      input.centralUserId || input.localUserId,
    );
    if (!snapshot) {
      // Do not revoke on a failed lookup: an outage must not remove access.
      return this.emptyResult('central_unreachable');
    }

    const result = await this.reconcile({
      localUserId: input.localUserId,
      centralUserId: input.centralUserId,
      entitlement: snapshot.entitlement ?? null,
      packages: snapshot.packages ?? null,
    });
    this.cache.set(key, { checkedAt: Date.now(), result });
    return result;
  }

  /**
   * Reconciles packages that arrived with the SSO token exchange. The token
   * response already carries `user.packages`, so no extra Central call is
   * needed on login.
   */
  async reconcileFromLogin(
    input: ReconcileCentralPassesInput,
  ): Promise<CentralPassSyncResult> {
    const result = await this.reconcile(input);
    if (result.checked) {
      const key = input.centralUserId || input.localUserId;
      this.cache.set(key, { checkedAt: Date.now(), result });
    }
    return result;
  }

  async reconcile(
    input: ReconcileCentralPassesInput,
  ): Promise<CentralPassSyncResult> {
    const packages = Array.isArray(input.packages) ? input.packages : null;
    if (!packages) {
      // A partial login payload must not revoke existing grants.
      return this.emptyResult('no_packages');
    }

    const now = input.now ?? new Date();
    const keepTransactionIds = new Set<string>();
    const applied: CentralPassSyncEntry[] = [];
    let satisfiedByLocal = 0;

    for (const pkg of packages) {
      try {
        const resolved = await this.mapper.resolve(pkg, now);
        if (!resolved) continue;

        keepTransactionIds.add(resolved.transactionId);

        const result = await this.grants.reconcileCentralGrant({
          userId: input.localUserId,
          plan: resolved.plan,
          transactionId: resolved.transactionId,
          externalPlanId: resolved.externalPlanId,
          expiresAt: resolved.expiresAt,
          metadata: {
            centralPackageId: resolved.packageId,
            centralPlanType: resolved.package.planType ?? 'ACCESS',
            centralSource: resolved.package.source ?? null,
            centralBillingCycle: resolved.package.billingCycle ?? null,
            syncedAt: now.toISOString(),
            createdSnapshot: resolved.createdSnapshot,
          },
        });

        if (result.outcome === 'satisfied_by_local') {
          satisfiedByLocal += 1;
          continue;
        }

        if (result.outcome === 'granted' || result.outcome === 'extended') {
          const configuration =
            (resolved.plan.configuration as Record<string, any>) ?? {};
          applied.push({
            planId: resolved.plan.id,
            planName: resolved.plan.name,
            source: 'central',
            status: 'active',
            externalPlanId: resolved.externalPlanId,
            centralPackageId: resolved.packageId,
            expiresAt: resolved.expiresAt.toISOString(),
            quotas: (configuration.quotas ?? {}) as Record<string, unknown>,
            limits: (configuration.featureFlags ?? {}) as Record<
              string,
              unknown
            >,
            features: resolved.plan.features ?? [],
          });
        }
      } catch (err: any) {
        // Keep the existing grant for this package: a mapping error must not
        // be interpreted as "Central cancelled the pass".
        const transactionId = this.mapper.resolveTransactionId(pkg);
        if (transactionId) keepTransactionIds.add(transactionId);

        this.logger.warn(
          `Central access-pass sync failed for package ${
            pkg?.id ?? pkg?.packageId ?? 'unknown'
          }: ${err?.message || err}`,
        );
      }
    }

    const revoked = await this.grants.revokeCentralGrantsExcept(
      input.localUserId,
      keepTransactionIds,
    );

    if (applied.length || revoked) {
      this.logger.log(
        `Central access-pass sync for user ${input.localUserId}: ` +
          `${applied.length} applied, ${revoked} revoked, ` +
          `${satisfiedByLocal} already covered locally`,
      );
    }

    return {
      checked: true,
      checkedAt: now.toISOString(),
      applied,
      revoked,
      satisfiedByLocal,
    };
  }

  private emptyResult(reason: string): CentralPassSyncResult {
    return {
      checked: false,
      checkedAt: new Date().toISOString(),
      reason,
      applied: [],
      revoked: 0,
      satisfiedByLocal: 0,
    };
  }
}
