import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { MembershipService } from '../membership/membership.service';
import { PublicTakedealsOfferQueryDto } from './dto/takedeals-query.dto';
import { TakedealsClick } from './entities/takedeals-click.entity';
import { TakedealsCoupon } from './entities/takedeals-coupon.entity';
import { TakedealsOffer } from './entities/takedeals-offer.entity';
import {
  TAKEDEALS_AFFILIATE_DISCLOSURE,
  TAKEDEALS_PLAN_ONLY_PUBLISHABLE_SQL,
  TAKEDEALS_PUBLISHABLE_SQL,
} from './takedeals.constants';
import { isSafeHttpUrl } from './takedeals.mapper';

export interface TakedealsClickContext {
  source?: string;
  placement?: string;
  referrer?: string;
  userAgent?: string;
  ip?: string;
}

@Injectable()
export class TakedealsPublicService {
  constructor(
    private readonly membershipService: MembershipService,
    @InjectRepository(TakedealsOffer)
    private readonly offerRepository: Repository<TakedealsOffer>,
    @InjectRepository(TakedealsCoupon)
    private readonly couponRepository: Repository<TakedealsCoupon>,
    @InjectRepository(TakedealsClick)
    private readonly clickRepository: Repository<TakedealsClick>,
  ) {}

  async listOffers(query: PublicTakedealsOfferQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    const qb = this.offerRepository
      .createQueryBuilder('offer')
      .where(TAKEDEALS_PUBLISHABLE_SQL);

    if (query.q) {
      qb.andWhere(
        '(offer.title ILIKE :q OR offer.description ILIKE :q OR offer.shortDescription ILIKE :q OR offer.merchantName ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }
    if (query.categoryId) {
      qb.andWhere('offer.mcomCategoryId = :categoryId', {
        categoryId: query.categoryId,
      });
    }
    if (query.sectorId) {
      qb.andWhere('offer.mcomSectorId = :sectorId', {
        sectorId: query.sectorId,
      });
    }
    if (query.merchantId) {
      qb.andWhere('offer.externalMerchantId = :merchantId', {
        merchantId: query.merchantId,
      });
    }
    if (query.offerType) {
      qb.andWhere('offer.offerType = :offerType', {
        offerType: query.offerType,
      });
    }
    if (query.placement) {
      qb.andWhere('offer.placement = :placement', {
        placement: query.placement,
      });
    }
    if (query.country) {
      qb.andWhere('offer.countryCode = :country', { country: query.country });
    }

    qb.orderBy('offer.isFeatured', 'DESC')
      .addOrderBy('offer.displayOrder', 'ASC')
      .addOrderBy('offer.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [offers, total] = await qb.getManyAndCount();
    const couponCodes = await this.loadCouponCodes(offers);

    return {
      data: offers.map((offer) =>
        this.toPublicOffer(
          offer,
          couponCodes.get(offer.externalCouponId ?? ''),
        ),
      ),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async listDeals(query: PublicTakedealsOfferQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    // /deals is the single public marketplace for every published public
    // offer. Only plan-only offers are withheld for the business dashboard.
    const qb = this.offerRepository
      .createQueryBuilder('offer')
      .where(TAKEDEALS_PUBLISHABLE_SQL);

    if (query.q) {
      qb.andWhere(
        '(offer.title ILIKE :q OR offer.description ILIKE :q OR offer.merchantName ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }
    if (query.merchantId) {
      qb.andWhere('offer.externalMerchantId = :merchantId', {
        merchantId: query.merchantId,
      });
    }
    if (query.offerType) {
      qb.andWhere('offer.offerType = :offerType', {
        offerType: query.offerType,
      });
    }

    qb.orderBy('offer.isFeatured', 'DESC')
      .addOrderBy('offer.displayOrder', 'ASC')
      .addOrderBy('offer.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [offers, total] = await qb.getManyAndCount();
    const couponCodes = await this.loadCouponCodes(offers);

    return {
      data: offers.map((offer) =>
        this.toPublicOffer(
          offer,
          couponCodes.get(offer.externalCouponId ?? ''),
        ),
      ),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Authenticated business-only feed. The user's effective plan variant is
   * resolved server-side; the client never chooses which plans it can see.
   */
  async listBusinessDeals(query: PublicTakedealsOfferQueryDto, user: User) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    const access = await this.resolvePlanAccess(user);

    if (!access.planVariantId) {
      return {
        data: [],
        total: 0,
        page,
        limit,
        totalPages: 1,
        planVariantId: null,
        planLabel: null,
      };
    }

    const qb = this.offerRepository
      .createQueryBuilder('offer')
      .where(TAKEDEALS_PLAN_ONLY_PUBLISHABLE_SQL)
      .andWhere('jsonb_exists(offer."allowedPlanVariantIds", :planVariantId)', {
        planVariantId: access.planVariantId,
      });

    if (query.q) {
      qb.andWhere(
        '(offer.title ILIKE :q OR offer.description ILIKE :q OR offer.shortDescription ILIKE :q OR offer.merchantName ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }
    if (query.merchantId) {
      qb.andWhere('offer.externalMerchantId = :merchantId', {
        merchantId: query.merchantId,
      });
    }

    qb.orderBy('offer.isFeatured', 'DESC')
      .addOrderBy('offer.displayOrder', 'ASC')
      .addOrderBy('offer.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [offers, total] = await qb.getManyAndCount();
    const couponCodes = await this.loadCouponCodes(offers);

    return {
      data: offers.map((offer) =>
        this.toPublicOffer(
          offer,
          couponCodes.get(offer.externalCouponId ?? ''),
        ),
      ),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      planVariantId: access.planVariantId,
      planLabel: access.planLabel,
    };
  }

  /** Same eligibility check for a single plan-only offer. */
  async getBusinessOffer(id: string, user: User) {
    const access = await this.resolvePlanAccess(user);
    if (!access.planVariantId) {
      throw new ForbiddenException(
        'Your current plan does not include partner-only deals.',
      );
    }

    const offer = await this.offerRepository
      .createQueryBuilder('offer')
      .where('offer.id = :id', { id })
      .andWhere(TAKEDEALS_PLAN_ONLY_PUBLISHABLE_SQL)
      .andWhere('jsonb_exists(offer."allowedPlanVariantIds", :planVariantId)', {
        planVariantId: access.planVariantId,
      })
      .getOne();

    if (!offer) {
      throw new NotFoundException('This deal is not available to your plan.');
    }

    const couponCodes = await this.loadCouponCodes([offer]);
    return this.toPublicOffer(
      offer,
      couponCodes.get(offer.externalCouponId ?? ''),
    );
  }

  async getOffer(id: string) {
    const offer = await this.offerRepository
      .createQueryBuilder('offer')
      .where('offer.id = :id', { id })
      .andWhere(TAKEDEALS_PUBLISHABLE_SQL)
      .getOne();

    if (!offer) {
      throw new NotFoundException('This offer is no longer available.');
    }

    const couponCodes = await this.loadCouponCodes([offer]);
    return this.toPublicOffer(
      offer,
      couponCodes.get(offer.externalCouponId ?? ''),
    );
  }

  async recordClick(offerId: string, context: TakedealsClickContext) {
    const offer = await this.offerRepository.findOne({
      where: { id: offerId },
    });

    if (!offer || !this.isPublishable(offer)) {
      throw new NotFoundException('This offer is no longer available.');
    }

    await this.assertCouponStillAvailable(offer);

    return this.saveClick(offer, context);
  }

  /**
   * Authenticated click-through for plan-only deals. Returns the destination
   * rather than redirecting so the storefront can authenticate with its bearer
   * token before opening the external merchant in a new tab.
   */
  async recordBusinessClick(
    offerId: string,
    context: TakedealsClickContext,
    user: User,
  ) {
    const access = await this.resolvePlanAccess(user);
    if (!access.planVariantId) {
      throw new ForbiddenException(
        'Your current plan does not include partner-only deals.',
      );
    }

    const offer = await this.offerRepository.findOne({
      where: { id: offerId },
    });
    if (
      !offer ||
      !this.isPlanOnlyPublishable(offer) ||
      !(offer.allowedPlanVariantIds ?? []).includes(access.planVariantId)
    ) {
      throw new ForbiddenException(
        'This deal is not available to your current plan.',
      );
    }

    await this.assertCouponStillAvailable(offer);

    return this.saveClick(offer, context);
  }

  private async assertCouponStillAvailable(
    offer: TakedealsOffer,
  ): Promise<void> {
    if (offer.sourceType !== 'coupon' || !offer.externalCouponId) return;

    const coupon = await this.couponRepository.findOne({
      where: { externalCouponId: offer.externalCouponId },
    });
    if (!coupon || !coupon.isActive || coupon.adminDisabled) {
      throw new ForbiddenException('This deal is no longer available.');
    }
    if (coupon.endDate && new Date(coupon.endDate).getTime() < Date.now()) {
      throw new ForbiddenException('This deal has expired.');
    }
  }

  private async saveClick(
    offer: TakedealsOffer,
    context: TakedealsClickContext,
  ) {
    const clickRef = `mcom-takedeals-${randomBytes(8).toString('hex')}`;
    await this.clickRepository.save(
      this.clickRepository.create({
        offerId: offer.id,
        merchantId: offer.externalMerchantId ?? null,
        couponId: offer.externalCouponId ?? null,
        clickRef,
        subId: offer.subId ?? null,
        source: context.source?.slice(0, 40) ?? 'marketplace',
        placement: context.placement?.slice(0, 40) ?? offer.placement,
        destinationUrl: offer.destinationUrl,
        trackingUrl: offer.resolvedTrackingUrl,
        referrer: context.referrer?.slice(0, 2048) ?? null,
        userAgent: context.userAgent?.slice(0, 512) ?? null,
        ipHash: this.hashIp(context.ip),
      }),
    );

    return {
      url: offer.resolvedTrackingUrl as string,
      clickRef,
    };
  }

  private isBasePublishable(offer: TakedealsOffer): boolean {
    const now = Date.now();
    return (
      offer.approvalStatus === 'approved' &&
      offer.publicationStatus === 'published' &&
      !offer.adminDisabled &&
      offer.upstreamActive &&
      isSafeHttpUrl(offer.resolvedTrackingUrl) &&
      (!offer.startDate || new Date(offer.startDate).getTime() <= now) &&
      (!offer.endDate || new Date(offer.endDate).getTime() >= now)
    );
  }

  /** Public clicks must never reach a business-only deal. */
  private isPublishable(offer: TakedealsOffer): boolean {
    return this.isBasePublishable(offer) && offer.visibility === 'public';
  }

  private isPlanOnlyPublishable(offer: TakedealsOffer): boolean {
    return (
      this.isBasePublishable(offer) &&
      offer.visibility === 'plan_only' &&
      (offer.allowedPlanVariantIds ?? []).length > 0
    );
  }

  /**
   * Resolve the plan variant that currently entitles this business. The
   * client never supplies a variant ID: plan-only deals are matched against
   * the effective Mall/CHS membership server-side.
   */
  private async resolvePlanAccess(
    user: User,
  ): Promise<{ planVariantId: string | null; planLabel: string | null }> {
    const effective = await this.membershipService.resolveEffectiveMembership(
      user.id || (user as any).userId,
    );
    const membership = effective?.membership;
    const variant = membership?.planVariant;

    if (!membership?.planVariantId || !variant) {
      return { planVariantId: null, planLabel: null };
    }

    const planName = variant.plan?.name ?? 'Plan';
    const tierName = variant.tierLevel?.name ?? 'STANDARD';
    const tierLabels: Record<string, string> = {
      STANDARD: 'Standard',
      PRO: 'Pro',
      PRO_PLUS: 'Pro+',
    };
    const tierLabel = tierLabels[tierName] ?? tierName;

    return {
      planVariantId: membership.planVariantId,
      planLabel: `${planName} · ${tierLabel}`,
    };
  }

  /**
   * Coupon codes are source data, never generated by MCOM. Only approved,
   * enabled coupons can contribute a code to a published offer.
   */
  private async loadCouponCodes(
    offers: TakedealsOffer[],
  ): Promise<Map<string, string>> {
    const ids = Array.from(
      new Set(
        offers
          .filter(
            (offer) => offer.sourceType === 'coupon' && offer.externalCouponId,
          )
          .map((offer) => offer.externalCouponId as string),
      ),
    );
    if (ids.length === 0) return new Map();

    const coupons = await this.couponRepository
      .createQueryBuilder('coupon')
      .where('coupon.externalCouponId IN (:...ids)', { ids })
      .andWhere('coupon.approvalStatus = :approved', { approved: 'approved' })
      .andWhere('coupon.adminDisabled = false')
      .andWhere('coupon.code IS NOT NULL')
      .getMany();

    return new Map(
      coupons.map((coupon) => [coupon.externalCouponId, coupon.code as string]),
    );
  }

  /**
   * Public responses are explicitly whitelisted. Internal fields (tracking
   * URL, subId, raw upstream payload, reviewer IDs, source IDs) must never
   * reach the storefront.
   */
  private toPublicOffer(offer: TakedealsOffer, couponCode?: string) {
    return {
      id: offer.id,
      title: offer.title,
      shortDescription: offer.shortDescription ?? null,
      description: offer.description ?? null,
      merchantName: offer.merchantName ?? null,
      images: offer.images ?? null,
      offerType: offer.offerType,
      promotionMethod: offer.promotionMethod ?? null,
      campaignLabel: offer.campaignLabel ?? null,
      placement: offer.placement,
      countryCode: offer.countryCode,
      currency: offer.currency,
      visibility: offer.visibility,
      termsAndConditions: offer.termsAndConditions ?? null,
      startDate: offer.startDate ?? null,
      endDate: offer.endDate ?? null,
      isFeatured: offer.isFeatured,
      couponCode: couponCode ?? null,
      sourceLabel:
        offer.promotionMethod === 'whole_merchant'
          ? 'Whole Merchant'
          : offer.offerType === 'coupon' || offer.offerType === 'deal'
            ? 'Coupon / Deal'
            : 'National Brand',
      affiliateDisclosure: TAKEDEALS_AFFILIATE_DISCLOSURE,
      external: true,
      created_at: offer.created_at,
    };
  }

  private hashIp(ip?: string): string | undefined {
    if (!ip) return undefined;
    const salt = process.env.TAKEDEALS_IP_HASH_SALT || 'mcom-mall';
    return createHash('sha256').update(`${salt}:${ip}`).digest('hex');
  }
}
