import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { penceAggregateToPounds } from '../../common/money/money';
import {
  AdminSubscriptionQueryDto,
  AdminSubscriptionStatus,
} from './dto/admin-subscription-query.dto';
import { Membership } from './entities/membership.entity';
import { MembershipPayment } from './entities/membership-payment.entity';

const DAY_MS = 86_400_000;

export interface AdminSubscriptionStats {
  total: number;
  active: number;
  expiringInSevenDays: number;
  cancelled: number;
  trials: number;
  revenue: number;
  currency: string;
}

@Injectable()
export class MembershipAdminService {
  constructor(
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @InjectRepository(MembershipPayment)
    private readonly payments: Repository<MembershipPayment>,
  ) {}

  async listSubscriptions(query: AdminSubscriptionQueryDto) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const now = new Date();

    const qb = this.memberships
      .createQueryBuilder('membership')
      .leftJoinAndSelect('membership.user', 'user')
      .leftJoinAndSelect('membership.planVariant', 'variant')
      .leftJoinAndSelect('variant.plan', 'plan')
      .leftJoinAndSelect('variant.tierLevel', 'tierLevel')
      .leftJoinAndSelect('membership.payment', 'payment')
      .andWhere(
        "(membership.renewalMethod IS NULL OR membership.renewalMethod != 'central_membership')",
      );

    this.applyStatusFilter(qb, query.status, now);

    if (query.search?.trim()) {
      const search = `%${query.search.trim()}%`;
      qb.andWhere(
        '(user.email ILIKE :search OR user.firstName ILIKE :search OR user.lastName ILIKE :search OR plan.name ILIKE :search)',
        { search },
      );
    }

    const [rows, total] = await qb
      .orderBy('membership.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: rows.map((membership) => this.toDto(membership, now)),
      total,
      page,
      limit,
      stats: await this.getStats(now),
    };
  }

  private applyStatusFilter(
    qb: SelectQueryBuilder<Membership>,
    status: AdminSubscriptionStatus | undefined,
    now: Date,
  ) {
    if (!status) return;

    if (status === 'active') {
      qb.andWhere('membership.isActive = true')
        .andWhere('membership.expiresAt > :now', { now })
        .andWhere("membership.renewalStatus != 'canceled'");
      return;
    }

    if (status === 'expired') {
      qb.andWhere(
        '(membership.isActive = false OR membership.expiresAt <= :now)',
        { now },
      ).andWhere("membership.renewalStatus != 'canceled'");
      return;
    }

    if (status === 'cancelled') {
      qb.andWhere("membership.renewalStatus = 'canceled'");
      return;
    }

    qb.andWhere("membership.renewalStatus = 'past_due'");
  }

  private formatTierName(name?: string | null): string | null {
    if (!name) return null;
    if (name === 'PRO_PLUS') return 'Pro+';
    if (name === 'PRO') return 'Pro';
    if (name === 'STANDARD') return 'Standard';
    return name;
  }

  private resolveStatus(
    membership: Membership,
    now: Date,
  ): AdminSubscriptionStatus {
    if (membership.renewalStatus === 'canceled') return 'cancelled';
    if (membership.renewalStatus === 'past_due') return 'past_due';
    if (membership.isActive && new Date(membership.expiresAt) > now) {
      return 'active';
    }
    return 'expired';
  }

  private toDto(membership: Membership, now: Date) {
    const user = membership.user;
    const variant = membership.planVariant;
    const plan = variant?.plan;
    const tier = variant?.tierLevel;
    const payment = membership.payment;

    const planName = plan?.name ?? null;
    const tierName = this.formatTierName(tier?.name);
    const name =
      [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
      user?.fullName ||
      user?.email ||
      'Unknown user';

    return {
      id: membership.id,
      userId: user?.id ?? null,
      user: user
        ? {
            id: user.id,
            name,
            email: user.email,
            phoneNumber: user.phoneNumber,
            profilePictureUrl: user.profilePictureUrl ?? null,
          }
        : null,
      planName,
      planSlug: plan?.slug ?? null,
      tierName,
      variantLabel:
        [planName, tierName].filter(Boolean).join(' \u00b7 ') || null,
      planType: membership.planType,
      isTrial: membership.isTrial,
      isActive: membership.isActive,
      autoRenew: membership.autoRenew,
      renewalStatus: membership.renewalStatus,
      status: this.resolveStatus(membership, now),
      startDate: membership.startDate ?? null,
      expiresAt: membership.expiresAt ?? null,
      nextChargeAt: membership.nextChargeAt ?? null,
      amount: payment?.amount ?? null,
      currency: payment?.currency ?? membership.renewalCurrency ?? 'GBP',
      paymentMethod: payment?.paymentMethod ?? null,
      paymentStatus: payment?.status ?? null,
      transactionId: payment?.transactionId ?? null,
      created_at: membership.created_at,
    };
  }

  private async getStats(now: Date): Promise<AdminSubscriptionStats> {
    const inSevenDays = new Date(now.getTime() + 7 * DAY_MS);
    const base = () =>
      this.memberships
        .createQueryBuilder('membership')
        .andWhere(
          "(membership.renewalMethod IS NULL OR membership.renewalMethod != 'central_membership')",
        );

    const [total, active, expiringInSevenDays, cancelled, trials, revenueRow] =
      await Promise.all([
        base().getCount(),
        base()
          .andWhere('membership.isActive = true')
          .andWhere('membership.expiresAt > :now', { now })
          .andWhere("membership.renewalStatus != 'canceled'")
          .getCount(),
        base()
          .andWhere('membership.isActive = true')
          .andWhere('membership.expiresAt > :now', { now })
          .andWhere('membership.expiresAt <= :inSevenDays', { inSevenDays })
          .andWhere("membership.renewalStatus != 'canceled'")
          .getCount(),
        base()
          .andWhere("membership.renewalStatus = 'canceled'")
          .getCount(),
        base().andWhere('membership.isTrial = true').getCount(),
        this.payments
          .createQueryBuilder('payment')
          .select('COALESCE(SUM(payment.amount), 0)', 'revenue')
          .getRawOne<{ revenue: string | number | null }>(),
      ]);

    return {
      total,
      active,
      expiringInSevenDays,
      cancelled,
      trials,
      revenue: penceAggregateToPounds(revenueRow?.revenue),
      currency: 'GBP',
    };
  }
}
