import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { McomCentralService } from '../../resources/sso/mcom-central.service';
import { MembershipService } from '../../resources/membership/membership.service';
import { AccessPassEntitlementService } from '../../resources/access-passes/services/access-pass-entitlement.service';
import { SubscriptionAccessCache } from './subscription-access.cache';
import { CentralAccessPassSyncService } from '../../resources/access-passes/central/central-access-pass-sync.service';

const SUBSCRIPTION_KEY = 'requireSubscription';

@Injectable()
export class SubscriptionGuard implements CanActivate {
  private readonly logger = new Logger(SubscriptionGuard.name);

  static clearCache(userId?: string) {
    SubscriptionAccessCache.clear(userId);
  }

  constructor(
    private readonly reflector: Reflector,
    private readonly mcomCentralService: McomCentralService,
    @Inject(forwardRef(() => MembershipService))
    private readonly membershipService: MembershipService,
    private readonly accessPassEntitlementService: AccessPassEntitlementService,
    private readonly centralAccessPassSync: CentralAccessPassSyncService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requireSubscription = this.reflector.getAllAndOverride<boolean>(
      SUBSCRIPTION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requireSubscription) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user?.id && !user?.userId) {
      throw new ForbiddenException('User not authenticated');
    }

    // Customers do not require a paid merchant subscription
    if (user?.role?.toString().toLowerCase() === 'customer') {
      return true;
    }

    const userId = user.id ?? user.userId;
    const centralUserId = user.centralUserId;

    // Cache by the Central id when present, otherwise by the local user id.
    // Access-pass grant/revoke clears both keys.
    const cacheKey = centralUserId || userId;
    const cached = SubscriptionAccessCache.get(cacheKey);
    if (cached !== null) {
      if (!cached) {
        throw new ForbiddenException('No active MCOM Mall subscription');
      }
      return true;
    }

    // Project Central-purchased access passes onto the local grant ledger
    // before resolving. The sync service has its own short TTL, so this does
    // not add a Central round-trip to every request.
    if (centralUserId) {
      try {
        await this.centralAccessPassSync.reconcileForUser({
          localUserId: userId,
          centralUserId,
        });
      } catch (e) {
        this.logger.warn(
          `Central access-pass sync failed for user ${
            centralUserId || userId
          }: ${e}`,
        );
      }
    }

    // Local entitlement resolution, highest precedence first:
    //   1. a plan bought directly from the Mall
    //   2. a CHS membership that bundles a Mall plan
    //   3. an active trial
    //   4. an active access pass (fallback)
    // A direct Mall plan therefore wins over an included CHS plan while it is
    // active, and the CHS grant takes over once it expires. An access pass is
    // only consulted when none of the plan sources is active.
    let hasLocalAccess = false;
    let accessExpiresAt: Date | null = null;
    try {
      const effective =
        await this.membershipService.resolveEffectiveMembership(userId);
      if (effective) {
        hasLocalAccess = true;
        request.membershipSource = effective.source;
        accessExpiresAt = effective.membership?.expiresAt ?? null;
      }
    } catch (e) {
      this.logger.warn(
        `Local membership check failed for user ${centralUserId || userId}: ${e}`,
      );
    }

    if (!hasLocalAccess) {
      try {
        const pass =
          await this.accessPassEntitlementService.getEffectivePass(userId);
        if (pass) {
          hasLocalAccess = true;
          request.membershipSource = 'access_pass';
          request.accessPassGrantId = pass.id;
          accessExpiresAt = pass.expiresAt;
        }
      } catch (e) {
        this.logger.warn(
          `Access pass check failed for user ${centralUserId || userId}: ${e}`,
        );
      }
    }

    if (hasLocalAccess) {
      SubscriptionAccessCache.set(cacheKey, true, accessExpiresAt);
      return true;
    }

    // Only a Central-backed plan needs the linked Central identity.
    if (!centralUserId) {
      throw new ForbiddenException(
        'MCOM Solutions user ID not found. Please re-authenticate via SSO.',
      );
    }

    // Query MCOM Solutions for CHS memberships (and Central trials) that have
    // not been delivered to the webhook yet. Central is only consulted when
    // there is no local/CHS/pass grant, so a Mall purchase is never overridden.
    const packages =
      await this.mcomCentralService.getUserPackages(centralUserId);

    const centralReachable = packages !== null;
    const isActive = packages?.isActive === true;

    if (centralReachable) {
      SubscriptionAccessCache.set(cacheKey, isActive);
    }

    if (isActive) {
      if (packages?.entitlement) {
        request.entitlement = packages.entitlement;
        request.isTrial = packages.isTrial;
        request.programmeTasks = packages.programmeTasks;
      }
      return true;
    }

    // Only throw if Central was reachable AND no local/CHS/pass access exists.
    if (centralReachable) {
      const reason = packages?.reason || 'NO_ACTIVE_ENTITLEMENT';
      const upgradeUrl =
        packages?.upgradeUrl ||
        `${this.mcomCentralService.getFrontendUrl()}/dashboard/memberships`;

      throw new ForbiddenException({
        message: 'subscription_required',
        reason,
        upgradeUrl,
      });
    }

    // Central unreachable and no local evidence: fail open so an outage does
    // not lock out legitimate CHS members mid-session.
    this.logger.warn(
      `MCOM Central unreachable for user ${centralUserId}, failing open`,
    );
    return true;
  }
}
