import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  ILike,
  LessThanOrEqual,
  MoreThan,
  Repository,
} from 'typeorm';
import { AccessPassGrant } from '../entities/access-pass-grant.entity';
import { AccessPassGrantEvent } from '../entities/access-pass-grant-event.entity';
import { AccessPassPlan } from '../entities/access-pass-plan.entity';
import { User } from '../../users/entities/user.entity';
import {
  AccessPassGrantEventType,
  AccessPassGrantStatus,
  AccessPassSource,
} from '../enums/access-pass.enums';
import { AdminGrantAccessPassDto } from '../dto/admin-grant-access-pass.dto';
import { SubscriptionAccessCache } from '../../../common/guards/subscription-access.cache';
import { addDaysUtc, maxDate } from '../utils/access-pass-date.util';
import { AccessPassEmailOutboxService } from './access-pass-email-outbox.service';
import { penceAggregateToPounds } from '../../../common/money/money';
import type { CentralGrantOutcome } from '../central/central-access-pass.types';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CAPABILITY_ENTITLEMENT_CHANGED } from '../../../common/capability/capability.events';

const DAY_MS = 86_400_000;

export interface GrantPassInput {
  userId: string;
  plan: AccessPassPlan;
  source: AccessPassSource;
  startsAt?: Date;
  expiresAt?: Date;
  /**
   * Earliest date the purchased duration should extend from. Used by the
   * "activate after my plan ends" fulfilment mode so the full duration lands
   * after the plan expiry instead of being consumed while the plan is active.
   */
  baseDate?: Date;
  durationDays?: number;
  codeId?: string | null;
  checkoutId?: string | null;
  transactionId?: string | null;
  paymentProvider?: string | null;
  grantedByAdminId?: string | null;
  externalPlanId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface GrantPassResult {
  grant: AccessPassGrant;
  extended: boolean;
}

export interface ReconcileCentralGrantInput {
  userId: string;
  plan: AccessPassPlan;
  transactionId: string;
  externalPlanId: string | null;
  expiresAt: Date;
  metadata?: Record<string, unknown> | null;
}

export interface ReconcileCentralGrantResult {
  outcome: CentralGrantOutcome;
  grant: AccessPassGrant | null;
}

export interface GrantListFilters {
  status?: AccessPassGrantStatus;
  planId?: string;
  source?: AccessPassSource;
  search?: string;
  page?: number;
  limit?: number;
}

function isUniqueViolation(err: any): boolean {
  return err?.code === '23505' || err?.driverError?.code === '23505';
}

@Injectable()
export class AccessPassGrantsService {
  private readonly logger = new Logger(AccessPassGrantsService.name);

  constructor(
    @InjectRepository(AccessPassGrant)
    private readonly grants: Repository<AccessPassGrant>,
    @InjectRepository(AccessPassPlan)
    private readonly plans: Repository<AccessPassPlan>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly emailOutbox: AccessPassEmailOutboxService,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  /**
   * Grants a pass or extends the active grant for the same plan.
   *
   * One retry handles the race where another transaction inserted the active
   * row between our SELECT and INSERT: Postgres raises 23505 only after the
   * winner has committed, so the retry sees it and extends instead.
   */
  async grantPass(input: GrantPassInput): Promise<GrantPassResult> {
    let result: GrantPassResult;
    try {
      result = await this.dataSource.transaction((manager) =>
        this.grantPassWithManager(manager, input),
      );
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      this.logger.warn(
        `Concurrent access-pass grant for user ${input.userId} / plan ${input.plan.id}; retrying as an extension`,
      );
      result = await this.dataSource.transaction((manager) =>
        this.grantPassWithManager(manager, input),
      );
    }

    await this.clearAccessCaches(input.userId);
    this.emitEntitlementChanged(input.userId, 'access_pass_granted');
    return result;
  }

  /**
   * Grant/extension logic that can participate in a caller's transaction
   * (used by row-locked code redemption). The caller owns the transaction and
   * the post-commit cache invalidation.
   */
  async grantPassWithManager(
    manager: import('typeorm').EntityManager,
    input: GrantPassInput,
    now = new Date(),
  ): Promise<GrantPassResult> {
    const duration = input.durationDays ?? input.plan.durationDays;
    const explicitExpiry = input.expiresAt ? new Date(input.expiresAt) : null;
    if (explicitExpiry && Number.isNaN(explicitExpiry.getTime())) {
      throw new BadRequestException('expiresAt is not a valid date');
    }

    // Serialise grant/extension for one account. Without this, two different
    // codes redeemed at the same time could both see "no active grant" and
    // race the partial unique index. Locking the user row is cheap and keeps
    // the whole grant decision ordered.
    await manager
      .getRepository(User)
      .createQueryBuilder('user')
      .setLock('pessimistic_write')
      .where('user.id = :id', { id: input.userId })
      .getOne();

    const grantRepo = manager.getRepository(AccessPassGrant);
    const eventRepo = manager.getRepository(AccessPassGrantEvent);

    const existing = await grantRepo
      .createQueryBuilder('grant')
      .setLock('pessimistic_write')
      .where('grant.userId = :userId', { userId: input.userId })
      .andWhere('grant.planId = :planId', { planId: input.plan.id })
      .andWhere('grant.status = :status', {
        status: AccessPassGrantStatus.ACTIVE,
      })
      .getOne();

    if (existing) {
      const before = new Date(existing.expiresAt);
      const base = input.baseDate
        ? maxDate(maxDate(now, before), input.baseDate)
        : maxDate(now, before);
      const target = explicitExpiry
        ? maxDate(before, explicitExpiry)
        : addDaysUtc(base, duration);

      if (target.getTime() <= before.getTime()) {
        return { grant: existing, extended: false };
      }

      existing.expiresAt = target;
      if (!existing.transactionId && input.transactionId) {
        existing.transactionId = input.transactionId;
      }
      if (!existing.paymentProvider && input.paymentProvider) {
        existing.paymentProvider = input.paymentProvider;
      }
      if (input.externalPlanId) {
        existing.externalPlanId = input.externalPlanId;
      }
      if (input.baseDate) {
        existing.metadata = {
          ...(existing.metadata ?? {}),
          activationAfter: base.toISOString(),
        };
      }
      const saved = await grantRepo.save(existing);
      const eventMetadata = {
        ...(input.metadata ?? {}),
        ...(input.baseDate ? { activationAfter: base.toISOString() } : {}),
      };

      await eventRepo.save(
        eventRepo.create({
          grantId: saved.id,
          eventType: AccessPassGrantEventType.EXTENDED,
          source: input.source,
          codeId: input.codeId ?? null,
          checkoutId: input.checkoutId ?? null,
          transactionId: input.transactionId ?? null,
          deltaDays: Math.max(
            1,
            Math.ceil((target.getTime() - before.getTime()) / DAY_MS),
          ),
          expiresAtBefore: before,
          expiresAtAfter: target,
          actorAdminId: input.grantedByAdminId ?? null,
          metadata: eventMetadata,
        }),
      );

      return { grant: saved, extended: true };
    }

    const startsAt = input.startsAt ?? now;
    const base = input.baseDate ? maxDate(startsAt, input.baseDate) : startsAt;
    const expiresAt = explicitExpiry ?? addDaysUtc(base, duration);
    if (expiresAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException(
        'Access pass expiry must be after its start date',
      );
    }

    const grantMetadata = {
      ...(input.metadata ?? {}),
      ...(input.baseDate ? { activationAfter: base.toISOString() } : {}),
    };
    const grant = grantRepo.create({
      userId: input.userId,
      planId: input.plan.id,
      codeId: input.codeId ?? null,
      source: input.source,
      status: AccessPassGrantStatus.ACTIVE,
      startsAt,
      expiresAt,
      planName: input.plan.name,
      durationDays: duration,
      features: input.plan.features ?? [],
      configuration: JSON.parse(JSON.stringify(input.plan.configuration ?? {})),
      price: input.plan.price ?? 0,
      currency: input.plan.currency ?? 'GBP',
      transactionId: input.transactionId ?? null,
      paymentProvider: input.paymentProvider ?? null,
      grantedByAdminId: input.grantedByAdminId ?? null,
      externalPlanId: input.externalPlanId ?? input.plan.externalPlanId ?? null,
      metadata: grantMetadata,
    });

    const saved = await grantRepo.save(grant);

    await eventRepo.save(
      eventRepo.create({
        grantId: saved.id,
        eventType: AccessPassGrantEventType.GRANTED,
        source: input.source,
        codeId: input.codeId ?? null,
        checkoutId: input.checkoutId ?? null,
        transactionId: input.transactionId ?? null,
        deltaDays: duration,
        expiresAtBefore: null,
        expiresAtAfter: expiresAt,
        actorAdminId: input.grantedByAdminId ?? null,
        metadata: grantMetadata,
      }),
    );

    return { grant: saved, extended: false };
  }

  resolveGrantById(id: string): Promise<AccessPassGrant | null> {
    return this.grants.findOne({ where: { id } });
  }

  /** Active, unexpired grant with the latest expiry. */
  resolveEffectiveGrant(
    userId: string,
    now = new Date(),
  ): Promise<AccessPassGrant | null> {
    return this.grants.findOne({
      where: {
        userId,
        status: AccessPassGrantStatus.ACTIVE,
        startsAt: LessThanOrEqual(now),
        expiresAt: MoreThan(now),
      },
      order: { expiresAt: 'DESC' },
    });
  }

  findActiveGrants(userId: string, now = new Date()) {
    return this.grants.find({
      where: {
        userId,
        status: AccessPassGrantStatus.ACTIVE,
        startsAt: LessThanOrEqual(now),
        expiresAt: MoreThan(now),
      },
      order: { expiresAt: 'DESC' },
    });
  }

  /**
   * Materialises one MCOM Central access-pass package.
   *
   * Central is an authoritative upstream for this grant, but a locally
   * purchased/code/admin grant for the same plan must never be overwritten.
   * When the local grant is already active it satisfies the Central pass; when
   * it has expired we close it before inserting the Central term so the partial
   * unique index can accept the new row.
   */
  async reconcileCentralGrant(
    input: ReconcileCentralGrantInput,
  ): Promise<ReconcileCentralGrantResult> {
    const now = new Date();
    if (input.expiresAt.getTime() <= now.getTime()) {
      return { outcome: 'skipped', grant: null };
    }

    const existing = await this.grants.findOne({
      where: {
        userId: input.userId,
        planId: input.plan.id,
        status: AccessPassGrantStatus.ACTIVE,
      },
      order: { expiresAt: 'DESC' },
    });

    if (existing && existing.source !== AccessPassSource.CENTRAL) {
      if (existing.expiresAt.getTime() > now.getTime()) {
        return { outcome: 'satisfied_by_local', grant: existing };
      }
      await this.markGrantExpired(existing.id, now);
    }

    const result = await this.grantPass({
      userId: input.userId,
      plan: input.plan,
      source: AccessPassSource.CENTRAL,
      expiresAt: input.expiresAt,
      transactionId: input.transactionId,
      paymentProvider: 'mcom_central',
      externalPlanId: input.externalPlanId,
      metadata: {
        ...(input.metadata ?? {}),
        centralPackageId: input.metadata?.centralPackageId ?? null,
      },
    });

    // A renewed Central package can have a new package id. Keep the grant's
    // namespace aligned so a later cancellation can find it.
    if (
      result.grant.source === AccessPassSource.CENTRAL &&
      result.grant.transactionId !== input.transactionId
    ) {
      await this.grants.update(result.grant.id, {
        transactionId: input.transactionId,
        externalPlanId: input.externalPlanId,
      });
      result.grant.transactionId = input.transactionId;
      result.grant.externalPlanId = input.externalPlanId;
    }

    const outcome: CentralGrantOutcome = existing
      ? result.extended
        ? 'extended'
        : 'unchanged'
      : 'granted';

    return { outcome, grant: result.grant };
  }

  /**
   * Revokes Central-sourced grants that are no longer present in the latest
   * Central package snapshot. Grants from a local purchase, code or admin are
   * never touched.
   */
  async revokeCentralGrantsExcept(
    userId: string,
    keepTransactionIds: Set<string>,
    reason = 'MCOM Central access pass is no longer active',
  ): Promise<number> {
    const active = await this.grants.find({
      where: {
        userId,
        source: AccessPassSource.CENTRAL,
        status: AccessPassGrantStatus.ACTIVE,
      },
    });

    let revoked = 0;
    for (const grant of active) {
      if (grant.transactionId && keepTransactionIds.has(grant.transactionId)) {
        continue;
      }
      try {
        await this.revokeWithOptions(grant.id, reason, null, false);
        revoked += 1;
      } catch (err: any) {
        this.logger.warn(
          `Could not revoke Central access-pass grant ${grant.id}: ${
            err?.message || err
          }`,
        );
      }
    }

    if (revoked > 0) {
      await this.clearAccessCaches(userId);
    }
    return revoked;
  }

  /** Closes an already-expired row so a fresh Central grant can be inserted. */
  private async markGrantExpired(grantId: string, now: Date): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(AccessPassGrant);
      const eventRepo = manager.getRepository(AccessPassGrantEvent);

      const grant = await repo
        .createQueryBuilder('grant')
        .setLock('pessimistic_write')
        .where('grant.id = :id', { id: grantId })
        .getOne();

      if (!grant || grant.status !== AccessPassGrantStatus.ACTIVE) return;

      grant.status = AccessPassGrantStatus.EXPIRED;
      const saved = await repo.save(grant);

      await eventRepo.save(
        eventRepo.create({
          grantId: saved.id,
          eventType: AccessPassGrantEventType.EXPIRED,
          source: saved.source,
          transactionId: saved.transactionId,
          expiresAtBefore: saved.expiresAt,
          expiresAtAfter: saved.expiresAt,
          metadata: {
            reason: 'Superseded by an active MCOM Central access pass',
            expiredAt: now.toISOString(),
          },
        }),
      );
    });
  }

  async revoke(
    grantId: string,
    reason: string,
    adminId?: string | null,
  ): Promise<AccessPassGrant> {
    return this.revokeWithOptions(grantId, reason, adminId, true);
  }

  private async revokeWithOptions(
    grantId: string,
    reason: string,
    adminId: string | null | undefined,
    queueEmail: boolean,
  ): Promise<AccessPassGrant> {
    const result = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(AccessPassGrant);
      const eventRepo = manager.getRepository(AccessPassGrantEvent);

      const grant = await repo
        .createQueryBuilder('grant')
        .setLock('pessimistic_write')
        .where('grant.id = :id', { id: grantId })
        .getOne();

      if (!grant) {
        throw new NotFoundException(
          `Access pass grant "${grantId}" was not found`,
        );
      }
      if (grant.status !== AccessPassGrantStatus.ACTIVE) {
        throw new BadRequestException(
          `Access pass grant is already ${grant.status}`,
        );
      }

      grant.status = AccessPassGrantStatus.REVOKED;
      grant.revokedAt = new Date();
      grant.revokedReason = reason;
      grant.revokedByAdminId = adminId ?? null;
      const saved = await repo.save(grant);

      await eventRepo.save(
        eventRepo.create({
          grantId: saved.id,
          eventType: AccessPassGrantEventType.REVOKED,
          source: saved.source,
          transactionId: saved.transactionId,
          expiresAtBefore: saved.expiresAt,
          expiresAtAfter: saved.expiresAt,
          actorAdminId: adminId ?? null,
          metadata: { reason },
        }),
      );

      return saved;
    });

    await this.clearAccessCaches(result.userId);
    this.emitEntitlementChanged(result.userId, 'access_pass_revoked');
    if (queueEmail) {
      await this.queueRevocationEmail(result, reason);
    }
    return result;
  }

  private async queueRevocationEmail(
    grant: AccessPassGrant,
    reason: string,
  ): Promise<void> {
    try {
      const user = await this.users.findOne({
        where: { id: grant.userId },
        select: ['id', 'email', 'firstName'],
      });
      if (!user?.email) return;
      await this.emailOutbox.enqueueRevocation({
        grant,
        recipientEmail: user.email,
        recipientName: user.firstName,
        reason,
      });
    } catch (err: any) {
      this.logger.warn(
        `Failed to queue access-pass revocation email for grant ${grant.id}: ${err?.message || err}`,
      );
    }
  }

  async adminGrant(
    dto: AdminGrantAccessPassDto,
    adminId?: string | null,
  ): Promise<GrantPassResult> {
    if (!dto.userId && !dto.email) {
      throw new BadRequestException('Either userId or email is required');
    }

    const user = dto.userId
      ? await this.users.findOne({ where: { id: dto.userId } })
      : await this.users.findOne({ where: { email: ILike(dto.email!) } });

    if (!user) {
      throw new NotFoundException(
        dto.userId
          ? `User "${dto.userId}" was not found`
          : `No account exists for "${dto.email}"`,
      );
    }

    const plan = await this.plans.findOne({ where: { id: dto.planId } });
    if (!plan) {
      throw new NotFoundException(
        `Access pass plan "${dto.planId}" was not found`,
      );
    }

    return this.grantPass({
      userId: user.id,
      plan,
      source: AccessPassSource.ADMIN,
      durationDays: dto.durationDays,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      transactionId: dto.transactionId ?? null,
      grantedByAdminId: adminId ?? null,
      metadata: dto.note ? { note: dto.note } : null,
    });
  }

  async list(filters: GrantListFilters = {}) {
    if (
      filters.status &&
      !Object.values(AccessPassGrantStatus).includes(filters.status)
    ) {
      throw new BadRequestException(
        `Unknown access-pass grant status "${filters.status}"`,
      );
    }
    if (
      filters.source &&
      !Object.values(AccessPassSource).includes(filters.source)
    ) {
      throw new BadRequestException(
        `Unknown access-pass source "${filters.source}"`,
      );
    }

    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));

    const qb = this.grants
      .createQueryBuilder('grant')
      .leftJoinAndSelect('grant.user', 'user')
      .leftJoinAndSelect('grant.plan', 'plan');

    if (filters.status) {
      qb.andWhere('grant.status = :status', { status: filters.status });
    }
    if (filters.planId) {
      qb.andWhere('grant.planId = :planId', { planId: filters.planId });
    }
    if (filters.source) {
      qb.andWhere('grant.source = :source', { source: filters.source });
    }
    if (filters.search?.trim()) {
      const search = `%${filters.search.trim()}%`;
      qb.andWhere(
        '(grant.planName ILIKE :search OR grant.transactionId ILIKE :search OR user.email ILIKE :search OR user.firstName ILIKE :search OR user.lastName ILIKE :search)',
        { search },
      );
    }

    const [data, total] = await qb
      .orderBy('grant.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }

  async getStats(source?: AccessPassSource) {
    const now = new Date();
    const inSevenDays = addDaysUtc(now, 7);
    const base = () => {
      const qb = this.grants.createQueryBuilder('grant');
      if (source) {
        qb.andWhere('grant.source = :source', { source });
      }
      return qb;
    };

    const [
      totalPlans,
      activePlans,
      totalGrants,
      activeGrants,
      expiredGrants,
      revokedGrants,
      expiringSoon,
      revenueRow,
    ] = await Promise.all([
      this.plans.count(),
      this.plans.count({ where: { isActive: true } }),
      base().getCount(),
      base()
        .andWhere('grant.status = :status', {
          status: AccessPassGrantStatus.ACTIVE,
        })
        .getCount(),
      base()
        .andWhere('grant.status = :status', {
          status: AccessPassGrantStatus.EXPIRED,
        })
        .getCount(),
      base()
        .andWhere('grant.status = :status', {
          status: AccessPassGrantStatus.REVOKED,
        })
        .getCount(),
      base()
        .andWhere('grant.status = :status', {
          status: AccessPassGrantStatus.ACTIVE,
        })
        .andWhere('grant.expiresAt > :now', { now })
        .andWhere('grant.expiresAt <= :inSevenDays', { inSevenDays })
        .getCount(),
      base()
        .select('COALESCE(SUM(grant.price), 0)', 'revenue')
        .getRawOne<{ revenue: string | number | null }>(),
    ]);

    return {
      plans: { total: totalPlans, active: activePlans },
      grants: {
        total: totalGrants,
        active: activeGrants,
        expired: expiredGrants,
        revoked: revokedGrants,
        expiringInSevenDays: expiringSoon,
        revenue: penceAggregateToPounds(revenueRow?.revenue),
        currency: 'GBP',
      },
    };
  }

  /**
   * The subscription guard caches by central user id when present. Clear both
   * identities so a freshly granted/revoked pass takes effect immediately.
   */
  async clearAccessCaches(userId: string): Promise<void> {
    try {
      SubscriptionAccessCache.clear(userId);
      const user = await this.users.findOne({
        where: { id: userId },
        select: ['id', 'centralUserId'],
      });
      if (user?.centralUserId) {
        SubscriptionAccessCache.clear(user.centralUserId);
      }
    } catch (err: any) {
      this.logger.warn(
        `Failed to clear access cache for user ${userId}: ${err?.message || err}`,
      );
    }
  }

  private emitEntitlementChanged(userId: string, reason: string): void {
    this.eventEmitter?.emit(CAPABILITY_ENTITLEMENT_CHANGED, {
      userId,
      reason,
    });
  }
}
