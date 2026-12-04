import {
  Injectable,
  ForbiddenException,
  Logger,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { MembershipService } from '../membership/membership.service';
import { CapabilityConfig as TierConfig } from './interfaces/capability-config.interface';
import { ProductService } from '../product/product.service';
import { ServicesService } from '../services/services.service';
import { GiftCardService } from '../gift-card/gift-card.service';
import { OfferService } from '../offer/offer.service';
import { PlansService } from '../plans/services/plans.service';
import { AccessPassEntitlementService } from '../access-passes/services/access-pass-entitlement.service';
import { AccessPassGrant } from '../access-passes/entities/access-pass-grant.entity';
import { daysRemaining } from '../access-passes/utils/access-pass-date.util';
import {
  NO_ENTITLEMENT_CAPABILITY_CONFIGURATION,
  normalizeCapabilityConfiguration,
} from '../../common/capability/capability-defaults';import {
  CapabilityUsageResources,
  QuotaLockService,
  QuotaResourceKey,
} from './quota-lock.service';

export type CapabilitySource = 'membership' | 'access_pass' | 'none';

export interface EffectiveCapability {
  config: TierConfig | null;
  source: CapabilitySource;
  accessPass?: AccessPassGrant | null;
}

export enum ActionType {
  REQUIRE_TIER = 'REQUIRE_TIER',
  CREATE_PRODUCT = 'CREATE_PRODUCT',
  CREATE_SERVICE = 'CREATE_SERVICE',
  CAN_SELL_PRODUCTS = 'CAN_SELL_PRODUCTS',
  CAN_SELL_SERVICES = 'CAN_SELL_SERVICES',
  CREATE_GIFT_CARD_TEMPLATE = 'CREATE_GIFT_CARD_TEMPLATE',
  CREATE_COUPON_TEMPLATE = 'CREATE_COUPON_TEMPLATE',
  CREATE_VOUCHER = 'CREATE_VOUCHER',
  CREATE_LOYALTY_PROGRAM = 'CREATE_LOYALTY_PROGRAM',
  IMPORT_PROMOTIONAL_PRODUCT = 'IMPORT_PROMOTIONAL_PRODUCT',
  IMPORT_PROMOTIONAL_SERVICE = 'IMPORT_PROMOTIONAL_SERVICE',
  ACCESS_ADVANCED_ANALYTICS = 'ACCESS_ADVANCED_ANALYTICS',
  USE_CUSTOM_BRANDING = 'USE_CUSTOM_BRANDING',
  CREATE_GROUP = 'CREATE_GROUP',
}

@Injectable()
export class CapabilityService {
  private readonly logger = new Logger(CapabilityService.name);

  constructor(
    @Inject(forwardRef(() => MembershipService))
    private readonly membershipService: MembershipService,
    @Inject(forwardRef(() => ProductService))
    private readonly productService: ProductService,
    @Inject(forwardRef(() => ServicesService))
    private readonly servicesService: ServicesService,
    @Inject(forwardRef(() => GiftCardService))
    private readonly giftCardService: GiftCardService,
    @Inject(forwardRef(() => OfferService))
    private readonly offerService: OfferService,
    @Inject(forwardRef(() => PlansService))
    private readonly plansService: PlansService,
    private readonly accessPassEntitlementService: AccessPassEntitlementService,
    private readonly quotaLockService: QuotaLockService,
  ) {}

  /**
   * Resolves the configuration and its source in one pass.
   *
   * Precedence: local plan / Central grant / trial (all represented by a
   * membership row) first, then the latest-expiring active access pass. Access
   * passes are deliberately the fallback; they never override a plan.
   */
  async getEffectiveConfigWithSource(
    userId: string,
  ): Promise<EffectiveCapability> {
    // 1. Membership (paid, assigned, trial or CHS bundled plan)
    const membership = await this.membershipService.findActiveWithTier(userId);
    if (membership && membership.isActive) {
      const isExpired =
        membership.expiresAt && new Date() > new Date(membership.expiresAt);
      if (!isExpired) {
        if (membership.planVariantId) {
          try {
            const { variant } = await this.plansService.resolveActivePrice(
              membership.planVariantId,
            );
            if (variant?.configuration) {
              return {
                config: normalizeCapabilityConfiguration(variant.configuration),
                source: 'membership',
              };
            }
          } catch (e) {
            this.logger.warn(
              `Failed to resolve variant configuration for membership variant ${membership.planVariantId}: ${e.message}`,
            );
          }
        }
      }
    }

    // 2. Access-pass fallback. Returning the snapshot (not the live plan)
    //    keeps an already-bought pass stable across catalogue edits.
    try {
      const pass =
        await this.accessPassEntitlementService.getEffectivePass(userId);
      if (pass?.configuration) {
        return {
          config: normalizeCapabilityConfiguration(pass.configuration),
          source: 'access_pass',
          accessPass: pass,
        };
      }
    } catch (e) {
      this.logger.warn(
        `Failed to resolve access pass for user ${userId}: ${e?.message || e}`,
      );
    }

    // Never fall back to an arbitrary plan: that would hand a free/unpaid user
    // the quotas and feature flags of whichever plan happened to sort first.
    return { config: null, source: 'none', accessPass: null };
  }

  async getEffectiveConfig(userId: string): Promise<TierConfig | null> {
    const effective = await this.getEffectiveConfigWithSource(userId);
    return effective.config;
  }

  async checkPermission(
    userId: string,
    action: ActionType,
    context?: any,
  ): Promise<void> {
    const config = await this.getEffectiveConfig(userId);

    if (!config) {
      throw new ForbiddenException(
        'Active membership or trial is required to perform this action.',
      );
    }

    switch (action) {
      case ActionType.CAN_SELL_PRODUCTS:
        if (!config.quotas.allowProductListing) {
          throw new ForbiddenException(
            'Your current tier/trial does not allow product listings.',
          );
        }
        break;
      case ActionType.CAN_SELL_SERVICES:
        if (!config.quotas.allowServiceListing) {
          throw new ForbiddenException(
            'Your current tier/trial does not allow service listings.',
          );
        }
        break;
      case ActionType.CREATE_PRODUCT:
        if (!config.quotas.allowProductListing) {
          throw new ForbiddenException(
            'Your current tier/trial does not allow product listings.',
          );
        }
        await this.checkProductLimit(
          userId,
          config,
          context?.currentCount as number | undefined,
        );
        break;
      case ActionType.CREATE_SERVICE:
        if (!config.quotas.allowServiceListing) {
          throw new ForbiddenException(
            'Your current tier/trial does not allow service listings.',
          );
        }
        await this.checkServiceLimit(
          userId,
          config,
          context?.currentCount as number | undefined,
        );
        break;
      case ActionType.CREATE_GIFT_CARD_TEMPLATE:
        if (!config.quotas.allowGiftCardCreation) {
          throw new ForbiddenException(
            'Your current plan does not include gift cards. Upgrade to create gift card templates.',
          );
        }
        const gcCount =
          context?.currentCount ??
          (await this.giftCardService.countTemplatesForOwner(userId));
        this.checkQuota(
          gcCount,
          config.quotas.maxGiftCardTemplates,
          'gift card templates',
        );
        break;
      case ActionType.CREATE_COUPON_TEMPLATE:
        if (!config.quotas.allowCouponCreation) {
          throw new ForbiddenException(
            'Your current plan does not include coupons. Upgrade to create coupons.',
          );
        }
        await this.checkQuotaResource(
          userId,
          config,
          'coupons',
          'coupons',
        );
        break;
      case ActionType.CREATE_VOUCHER:
        if (!config.quotas.allowVoucherCreation) {
          throw new ForbiddenException(
            'Your current plan does not include vouchers. Upgrade to create vouchers.',
          );
        }
        await this.checkQuotaResource(
          userId,
          config,
          'vouchers',
          'vouchers',
        );
        break;
      case ActionType.CREATE_LOYALTY_PROGRAM:
        if (!config.quotas.allowLoyaltyPrograms) {
          throw new ForbiddenException(
            'Your current plan does not include loyalty programmes. Upgrade to create one.',
          );
        }
        const loyaltyCount =
          context?.currentCount ??
          (await this.offerService.countForUser(userId));
        this.checkQuota(
          loyaltyCount,
          config.quotas.maxLoyaltyPrograms,
          'loyalty programs',
        );
        break;
      case ActionType.IMPORT_PROMOTIONAL_PRODUCT:
        if (!config.quotas.allowPromotionalProductImports) {
          throw new ForbiddenException(
            'Your current plan does not include promotional product imports.',
          );
        }
        await this.checkQuotaResource(
          userId,
          config,
          'promotionalProductImports',
          'promotional product imports',
        );
        break;
      case ActionType.IMPORT_PROMOTIONAL_SERVICE:
        if (!config.quotas.allowPromotionalServiceImports) {
          throw new ForbiddenException(
            'Your current plan does not include promotional service imports.',
          );
        }
        await this.checkQuotaResource(
          userId,
          config,
          'promotionalServiceImports',
          'promotional service imports',
        );
        break;
      case ActionType.ACCESS_ADVANCED_ANALYTICS:
        if (!config.featureFlags.advancedAnalytics) {
          throw new ForbiddenException(
            'Your current tier/trial does not allow access to advanced analytics.',
          );
        }
        break;
      case ActionType.USE_CUSTOM_BRANDING:
        if (!config.featureFlags.allowCustomBranding) {
          throw new ForbiddenException(
            'Your current tier/trial does not allow custom branding.',
          );
        }
        break;
      case ActionType.CREATE_GROUP:
        if (!config.featureFlags.allowGroupCreation) {
          throw new ForbiddenException(
            'Your current tier/trial does not allow creating groups.',
          );
        }
        break;
      default:
        break;
    }
  }

  async getUsageSummary(userId: string) {
    const { config, source, accessPass } =
      await this.getEffectiveConfigWithSource(userId);
    if (!config) {
      await this.quotaLockService.recomputeForUser(
        userId,
        NO_ENTITLEMENT_CAPABILITY_CONFIGURATION,
      );
      return {
        hasAccess: false,
        source: 'none',
        message: 'No active membership, trial or access pass found.',
      };
    }

    const resources = await this.quotaLockService.recomputeForUser(
      userId,
      config,
    );

    const legacy = (usage: typeof resources.products) => ({
      used: usage.used,
      locked: usage.locked,
      total: usage.total,
      limit: usage.limit,
      remaining: usage.remaining,
      allowed: usage.allowed,
      unlimited: usage.unlimited,
      canCreate: usage.canCreate,
    });

    return {
      hasAccess: true,
      source,
      planName: accessPass?.planName ?? null,
      expiresAt: accessPass?.expiresAt ?? null,
      daysRemaining: accessPass
        ? daysRemaining(accessPass.expiresAt)
        : null,
      disabledNavIds: config.disabledNavIds ?? [],
      resources,
      quotas: {
        products: legacy(resources.products),
        services: legacy(resources.services),
        giftCardTemplates: legacy(resources.giftCards),
        couponTemplates: legacy(resources.coupons),
        vouchers: legacy(resources.vouchers),
        loyaltyPrograms: legacy(resources.loyaltyPrograms),
        promotionalProductImports: legacy(
          resources.promotionalProductImports,
        ),
        promotionalServiceImports: legacy(
          resources.promotionalServiceImports,
        ),
        imagesPerListing: resources.imagesPerListing,
        featuredListings: legacy(resources.featuredListings),
      },
      features: config.featureFlags,
    };
  }

  /**
   * Recompute the persisted over-quota lock set for one user. Public queries
   * read this table, so it must run after any entitlement or resource change
   * that can move the active/locked boundary.
   */
  async recomputeQuotaLocks(userId: string) {
    const { config } = await this.getEffectiveConfigWithSource(userId);
    return this.quotaLockService.recomputeForUser(
      userId,
      config ?? NO_ENTITLEMENT_CAPABILITY_CONFIGURATION,
    );
  }

  /**
   * Enforce `maxImagesPerListing` for a product or service. Only image URLs
   * count; videos in the same media array do not consume an image slot.
   */
  async assertListingImageLimit(
    userId: string,
    media: string[] = [],
  ): Promise<void> {
    const config = await this.getEffectiveConfig(userId);
    if (!config) {
      throw new ForbiddenException(
        'Active membership or trial is required to perform this action.',
      );
    }

    const limit = config.quotas.maxImagesPerListing;
    if (limit === -1) return;

    const imageCount = (media ?? []).filter((url) =>
      CapabilityService.isListingImage(url),
    ).length;

    if (imageCount > limit) {
      throw new ForbiddenException(
        `Your current plan allows up to ${limit} image${
          limit === 1 ? '' : 's'
        } per listing.`,
      );
    }
  }

  /**
   * Enforce `featuredListingAllowance` across all of the owner's products and
   * services. Existing featured rows can be excluded when re-saving them so an
   * update does not consume a second slot for the same listing.
   */
  async assertFeaturedListingAllowed(
    userId: string,
    exclude?: { productId?: string; serviceId?: string },
  ): Promise<void> {
    const config = await this.getEffectiveConfig(userId);
    if (!config) {
      throw new ForbiddenException(
        'Active membership or trial is required to perform this action.',
      );
    }

    const limit = config.quotas.featuredListingAllowance;
    if (limit === -1) return;
    if (limit <= 0) {
      throw new ForbiddenException(
        'Your current plan does not include featured listings.',
      );
    }

    const [featuredProducts, featuredServices] = await Promise.all([
      this.productService.countFeaturedForUser(userId, exclude?.productId),
      this.servicesService.countFeaturedForUser(userId, exclude?.serviceId),
    ]);

    if (featuredProducts + featuredServices >= limit) {
      throw new ForbiddenException(
        `Your current plan allows ${limit} featured listing${
          limit === 1 ? '' : 's'
        }. Unfeature another listing before featuring this one.`,
      );
    }
  }

  private static isListingImage(url: unknown): boolean {
    return (
      typeof url === 'string' &&
      url.trim().length > 0 &&
      !/\.(mp4|webm|ogg|mov|avi|mkv)(\?.*)?$/i.test(url)
    );
  }

  private async checkProductLimit(
    userId: string,
    config: TierConfig,
    currentCountInput?: number,
  ) {
    const limit = config.quotas.maxProducts;
    if (limit === -1) return;

    const currentCount =
      currentCountInput ?? (await this.productService.countForUser(userId));

    if (currentCount >= limit) {
      throw new ForbiddenException(
        `You have reached your limit of ${limit} products.`,
      );
    }
  }

  private async checkServiceLimit(
    userId: string,
    config: TierConfig,
    currentCountInput?: number,
  ) {
    const limit = config.quotas.maxServices;
    if (limit === -1) return;

    const currentCount =
      currentCountInput ?? (await this.servicesService.countForUser(userId));

    if (currentCount >= limit) {
      throw new ForbiddenException(
        `You have reached your limit of ${limit} services.`,
      );
    }
  }

  private async checkQuotaResource(
    userId: string,
    config: TierConfig,
    key: QuotaResourceKey,
    resourceName: string,
  ) {
    const usage = await this.quotaLockService.getResourceUsage(
      userId,
      config,
      key,
    );
    if (!usage) return;
    if (!usage.allowed) {
      throw new ForbiddenException(
        `Your current plan does not include ${resourceName}.`,
      );
    }
    if (!usage.canCreate) {
      if (usage.limit === 0) {
        throw new ForbiddenException(
          `Your current plan does not include ${resourceName}.`,
        );
      }
      throw new ForbiddenException(
        `You have reached your limit of ${usage.limit} ${resourceName}.`,
      );
    }
  }

  private checkQuota(current: number, limit: number, resourceName: string) {
    if (limit === -1) return;
    if (current >= limit) {
      throw new ForbiddenException(
        `You have reached your limit of ${limit} ${resourceName}.`,
      );
    }
  }
}
