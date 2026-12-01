import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Business } from '../listings/entities/listing.entity';
import { MembershipService } from '../membership/membership.service';
import {
  PromotionOffer,
  PromotionOfferingType,
} from './entities/promotion-offer.entity';
import { PromotionOfferBusiness } from './entities/promotion-offer-business.entity';
import { BusinessPromotionOffer } from './entities/business-promotion-offer.entity';
import { PublicPromotionOfferQueryDto } from './dto/promotion-offer-query.dto';
import {
  ActionType,
  CapabilityService,
} from '../capability/capability.service';
import { QuotaLockService } from '../capability/quota-lock.service';

/**
 * Public and business-facing promotion catalogue.
 *
 * Promotions are a plain external link. There is no affiliate network, click
 * tracking or commission engine here: the customer is simply sent to the
 * page where the purchase or payment happens.
 */
@Injectable()
export class PromotionOffersService {
  constructor(
    @InjectRepository(PromotionOffer)
    private readonly offersRepository: Repository<PromotionOffer>,
    @InjectRepository(PromotionOfferBusiness)
    private readonly offerBusinessRepository: Repository<PromotionOfferBusiness>,
    @InjectRepository(BusinessPromotionOffer)
    private readonly businessOfferRepository: Repository<BusinessPromotionOffer>,
    @InjectRepository(Business)
    private readonly businessRepository: Repository<Business>,
    private readonly membershipService: MembershipService,
    private readonly capabilityService: CapabilityService,
    private readonly quotaLockService: QuotaLockService,
  ) {}

  private async getBusinessForUser(userId: string): Promise<Business> {
    const business = await this.businessRepository.findOne({
      where: { user: { id: userId } },
      relations: ['user'],
    });
    if (!business) {
      throw new BadRequestException(
        'No business profile is linked to this account.',
      );
    }
    return business;
  }

  /** Current subscription plan variant, used to gate plan-only promotions. */
  private async getPlanVariantId(userId: string): Promise<string | null> {
    const effective =
      await this.membershipService.resolveEffectiveMembership(userId);
    return effective?.membership?.planVariantId ?? null;
  }

  private assertLiveOffer(offer: PromotionOffer | null): PromotionOffer {
    if (!offer) {
      throw new NotFoundException('Promotion not found');
    }
    if (offer.status !== 'active') {
      throw new NotFoundException('Promotion is not available');
    }
    const now = Date.now();
    if (offer.startDate && new Date(offer.startDate).getTime() > now) {
      throw new NotFoundException('Promotion is not live yet');
    }
    if (offer.endDate && new Date(offer.endDate).getTime() < now) {
      throw new NotFoundException('Promotion has ended');
    }
    return offer;
  }

  private async isOfferAvailableToBusiness(
    offer: PromotionOffer,
    businessId: string,
    planVariantId?: string | null,
  ): Promise<boolean> {
    if (offer.visibility === 'plan_only') {
      if (
        !planVariantId ||
        !(offer.allowedPlanVariantIds ?? []).includes(planVariantId)
      ) {
        return false;
      }
    }

    if (offer.availability === 'all') return true;

    const selected = await this.offerBusinessRepository.findOne({
      where: { offerId: offer.id, businessId },
    });
    if (selected) return true;

    const imported = await this.businessOfferRepository.findOne({
      where: { offerId: offer.id, businessId, isActive: true },
    });
    return !!imported;
  }

  async getStorefrontOffers(
    businessId: string,
    offeringType?: PromotionOfferingType,
  ) {
    const qb = this.offersRepository
      .createQueryBuilder('offer')
      .innerJoin(
        BusinessPromotionOffer,
        'bpo',
        'bpo.offerId = offer.id AND bpo.businessId = :businessId AND bpo.isActive = true',
        { businessId },
      )
      .where('offer.status = :status', { status: 'active' })
      .andWhere('(offer.startDate IS NULL OR offer.startDate <= NOW())')
      .andWhere('(offer.endDate IS NULL OR offer.endDate >= NOW())');

    if (offeringType) {
      qb.andWhere('offer.offeringType = :offeringType', { offeringType });
    }

    qb.orderBy('offer.isFeatured', 'DESC')
      .addOrderBy('offer.displayOrder', 'ASC')
      .addOrderBy('offer.created_at', 'DESC');

    return qb.getMany();
  }

  async getPublicOffers(query: PublicPromotionOfferQueryDto) {
    const {
      page = 1,
      limit = 24,
      offeringType,
      search,
      sector,
      sectorId,
      category,
      categoryId,
      subCategoryId,
      businessId,
    } = query;

    const qb = this.businessOfferRepository
      .createQueryBuilder('claim')
      .innerJoinAndSelect('claim.offer', 'offer')
      .innerJoinAndSelect('claim.business', 'business')
      .where('claim.isActive = true')
      .andWhere('business.status = :businessStatus', {
        businessStatus: 'published',
      })
      .andWhere('offer.status = :status', { status: 'active' })
      .andWhere('(offer.startDate IS NULL OR offer.startDate <= NOW())')
      .andWhere('(offer.endDate IS NULL OR offer.endDate >= NOW())');

    this.quotaLockService.applyLockExclusion(
      qb,
      'claim',
      'promotional_product_import',
    );
    this.quotaLockService.applyLockExclusion(
      qb,
      'claim',
      'promotional_service_import',
    );

    if (businessId) {
      qb.andWhere('claim.businessId = :businessId', { businessId });
    }
    if (offeringType) {
      qb.andWhere('offer.offeringType = :offeringType', { offeringType });
    }
    if (sectorId) {
      qb.andWhere('offer.sectorId = :sectorId', { sectorId });
    } else if (sector) {
      qb.andWhere('offer.sector = :sector', { sector });
    }
    if (categoryId) {
      qb.andWhere('offer.categoryId = :categoryId', { categoryId });
    } else if (category) {
      qb.andWhere('offer.category = :category', { category });
    }
    if (subCategoryId) {
      qb.andWhere('offer.subCategoryId = :subCategoryId', { subCategoryId });
    }
    if (search) {
      qb.andWhere(
        '(offer.name ILIKE :search OR offer.description ILIKE :search OR offer.shortDescription ILIKE :search OR offer.brand ILIKE :search OR business.businessName ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    qb.orderBy('offer.isFeatured', 'DESC')
      .addOrderBy('offer.displayOrder', 'ASC')
      .addOrderBy('claim.importedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [claims, total] = await qb.getManyAndCount();

    return {
      data: claims.map((claim) => ({
        ...claim.offer,
        businessId: claim.businessId,
        businessName: claim.business?.businessName || 'Business',
        claimedAt: claim.importedAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async getPublicOffer(id: string) {
    const offer = await this.offersRepository.findOne({ where: { id } });
    return this.assertLiveOffer(offer);
  }

  async getBusinessCatalogue(
    userId: string,
    offeringType?: PromotionOfferingType,
  ) {
    const business = await this.getBusinessForUser(userId);
    const planVariantId = await this.getPlanVariantId(userId);

    const qb = this.offersRepository
      .createQueryBuilder('offer')
      .where('offer.status = :status', { status: 'active' })
      .andWhere('(offer.startDate IS NULL OR offer.startDate <= NOW())')
      .andWhere('(offer.endDate IS NULL OR offer.endDate >= NOW())')
      .andWhere(
        `(
          offer.availability = :all
          OR EXISTS (
            SELECT 1 FROM promotion_offer_businesses pob
            WHERE pob."offerId" = offer.id AND pob."businessId" = :businessId
          )
          OR EXISTS (
            SELECT 1 FROM business_promotion_offers bpo
            WHERE bpo."offerId" = offer.id
              AND bpo."businessId" = :businessId
              AND bpo."isActive" = true
          )
        )`,
        { all: 'all', businessId: business.id },
      );

    if (planVariantId) {
      qb.andWhere(
        `(
          offer.visibility = :publicVisibility
          OR (
            offer.visibility = :planVisibility
            AND jsonb_exists(offer."allowedPlanVariantIds", :planVariantId)
          )
        )`,
        {
          publicVisibility: 'public',
          planVisibility: 'plan_only',
          planVariantId,
        },
      );
    } else {
      qb.andWhere('offer.visibility = :publicVisibility', {
        publicVisibility: 'public',
      });
    }

    if (offeringType) {
      qb.andWhere('offer.offeringType = :offeringType', { offeringType });
    }

    qb.orderBy('offer.isFeatured', 'DESC')
      .addOrderBy('offer.displayOrder', 'ASC')
      .addOrderBy('offer.created_at', 'DESC');

    const [offers, imports] = await Promise.all([
      qb.getMany(),
      this.businessOfferRepository.find({
        where: { businessId: business.id },
      }),
    ]);

    const importMap = new Map(imports.map((item) => [item.offerId, item]));
    const [lockedProducts, lockedServices] = await Promise.all([
      this.quotaLockService.getLockedIdSetForUser(userId, [
        'promotional_product_import',
      ]),
      this.quotaLockService.getLockedIdSetForUser(userId, [
        'promotional_service_import',
      ]),
    ]);
    const lockedImportIds = new Set([...lockedProducts, ...lockedServices]);

    return {
      businessId: business.id,
      businessName: business.businessName,
      data: offers.map((offer) => {
        const importRecord = importMap.get(offer.id);
        return {
          ...offer,
          imported: !!importRecord?.isActive,
          quotaLocked: importRecord
            ? importRecord.isActive && lockedImportIds.has(importRecord.id)
            : false,
          importedAt: importRecord?.isActive
            ? importRecord.importedAt
            : null,
          removedAt: importRecord?.removedAt ?? null,
        };
      }),
      total: offers.length,
      importedCount: offers.filter(
        (offer) => importMap.get(offer.id)?.isActive,
      ).length,
    };
  }

  async importOffer(userId: string, offerId: string) {
    const business = await this.getBusinessForUser(userId);
    const planVariantId = await this.getPlanVariantId(userId);
    const offer = this.assertLiveOffer(
      await this.offersRepository.findOne({ where: { id: offerId } }),
    );

    const available = await this.isOfferAvailableToBusiness(
      offer,
      business.id,
      planVariantId,
    );
    if (!available) {
      throw new ForbiddenException(
        'This promotion has not been made available to your business.',
      );
    }

    let record = await this.businessOfferRepository.findOne({
      where: { businessId: business.id, offerId },
    });

    if (!record?.isActive) {
      const action =
        offer.offeringType === 'service'
          ? ActionType.IMPORT_PROMOTIONAL_SERVICE
          : offer.offeringType === 'product'
            ? ActionType.IMPORT_PROMOTIONAL_PRODUCT
            : null;
      if (action) {
        await this.capabilityService.checkPermission(userId, action);
      }
    }

    if (record) {
      record.isActive = true;
      record.removedAt = null;
      record.importedAt = new Date();
      record.importedByUserId = userId;
    } else {
      record = this.businessOfferRepository.create({
        businessId: business.id,
        offerId,
        isActive: true,
        importedAt: new Date(),
        importedByUserId: userId,
      });
    }

    const saved = await this.businessOfferRepository.save(record);
    await this.capabilityService.recomputeQuotaLocks(userId);
    return saved;
  }

  async removeImport(userId: string, offerId: string) {
    const business = await this.getBusinessForUser(userId);
    const record = await this.businessOfferRepository.findOne({
      where: { businessId: business.id, offerId },
    });

    if (!record) {
      throw new NotFoundException(
        'This promotion is not in your storefront.',
      );
    }

    record.isActive = false;
    record.removedAt = new Date();
    await this.businessOfferRepository.save(record);
    await this.capabilityService.recomputeQuotaLocks(userId);

    return { message: 'Promotion removed from your storefront.' };
  }

  /**
   * Sends the customer straight to the external purchase page. No tracking
   * parameters are added and no affiliate data is stored.
   */
  async recordClick(offerId: string) {
    const offer = this.assertLiveOffer(
      await this.offersRepository.findOne({ where: { id: offerId } }),
    );
    return { url: offer.destinationUrl };
  }

  /**
   * Kept for older clients. Promotions are not affiliate-tracked, so there is
   * no performance data to report.
   */
  async getBusinessPerformance(userId: string) {
    const business = await this.getBusinessForUser(userId);
    const imports = await this.businessOfferRepository.find({
      where: { businessId: business.id, isActive: true },
      relations: ['offer'],
      withDeleted: true,
    });

    return {
      businessId: business.id,
      businessName: business.businessName,
      summary: {
        promotedOffers: imports.length,
        totalClicks: 0,
        transactions: 0,
        pendingTransactions: 0,
        approvedTransactions: 0,
        rejectedTransactions: 0,
        approvedCommission: 0,
        pendingCommission: 0,
        businessEarnings: 0,
        conversionRate: 0,
      },
      byOffer: imports.map((importRecord) => ({
        offerId: importRecord.offerId,
        name: importRecord.offer?.name || 'Promotion',
        offeringType: importRecord.offer?.offeringType || 'product',
        advertiserName: importRecord.offer?.brand || null,
        images: importRecord.offer?.images || [],
        importedAt: importRecord.importedAt,
        clicks: 0,
        transactions: 0,
        approvedCommission: 0,
        pendingCommission: 0,
        rejectedCommission: 0,
        conversionRate: 0,
      })),
      recentClicks: [],
      recentTransactions: [],
    };
  }
}
