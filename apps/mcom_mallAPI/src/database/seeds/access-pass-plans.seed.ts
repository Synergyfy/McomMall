import dataSource from '../data-source';
import {
  AccessPassPlan,
  AccessPassPlanVisibility,
} from '../../resources/access-passes/entities/access-pass-plan.entity';

const sharedQuotas = {
  allowProductListing: true,
  allowServiceListing: true,
  allowCouponCreation: true,
  allowVoucherCreation: false,
  allowGiftCardCreation: false,
  allowLoyaltyPrograms: false,
  allowPromotionalProductImports: false,
  allowPromotionalServiceImports: false,
  maxGiftCardTemplates: 0,
  maxCouponTemplates: 1,
  maxVoucherTemplates: 0,
  maxLoyaltyPrograms: 0,
  maxPromotionalProductImports: 0,
  maxPromotionalServiceImports: 0,
  maxImagesPerListing: 3,
  featuredListingAllowance: 0,
};

const sharedFlags = {
  priorityInSearch: false,
  advancedAnalytics: true,
  dedicatedSupport: false,
  allowCustomBranding: false,
  allowGroupCreation: false,
};

const plans: Array<Partial<AccessPassPlan>> = [
  {
    name: 'Starter Boost',
    slug: 'starter-boost',
    description: 'A free 30-day boost for testing the waters.',
    price: 0,
    currency: 'GBP',
    durationDays: 30,
    features: [
      '5 product listings',
      '5 service listings',
      'Advanced analytics',
    ],
    configuration: {
      quotas: {
        ...sharedQuotas,
        maxProducts: 5,
        maxServices: 5,
      },
      featureFlags: { ...sharedFlags },
      disabledNavIds: [],
    },
    isActive: true,
    purchaseEnabled: true,
    codeRedemptionEnabled: true,
    visibility: AccessPassPlanVisibility.PUBLIC,
    isSnapshot: false,
    externalPlanId: 'starter-boost',
  },
  {
    name: 'Growth Pass',
    slug: 'growth-pass',
    description:
      'More listings, more templates and analytics for a busy month.',
    price: 19.99,
    currency: 'GBP',
    durationDays: 30,
    features: [
      '20 product listings',
      '20 service listings',
      'Priority search placement',
    ],
    configuration: {
      quotas: {
        ...sharedQuotas,
        allowVoucherCreation: true,
        allowGiftCardCreation: true,
        allowLoyaltyPrograms: true,
        allowPromotionalProductImports: true,
        allowPromotionalServiceImports: true,
        maxProducts: 20,
        maxServices: 20,
        maxGiftCardTemplates: 3,
        maxCouponTemplates: 5,
        maxVoucherTemplates: 2,
        maxLoyaltyPrograms: 1,
        maxPromotionalProductImports: 5,
        maxPromotionalServiceImports: 5,
        maxImagesPerListing: 5,
        featuredListingAllowance: 2,
      },
      featureFlags: {
        ...sharedFlags,
        priorityInSearch: true,
        allowGroupCreation: true,
      },
      disabledNavIds: [],
    },
    isActive: true,
    purchaseEnabled: true,
    codeRedemptionEnabled: true,
    visibility: AccessPassPlanVisibility.PUBLIC,
    isSnapshot: false,
    externalPlanId: 'growth-pass',
  },
  {
    name: 'Market Leader',
    slug: 'market-leader',
    description:
      'A full quarter of unlimited capacity and every growth tool.',
    price: 49.99,
    currency: 'GBP',
    durationDays: 90,
    features: [
      'Unlimited product listings',
      'Unlimited service listings',
      'Unlimited coupon templates',
    ],
    configuration: {
      quotas: {
        ...sharedQuotas,
        allowVoucherCreation: true,
        allowGiftCardCreation: true,
        allowLoyaltyPrograms: true,
        allowPromotionalProductImports: true,
        allowPromotionalServiceImports: true,
        maxProducts: -1,
        maxServices: -1,
        maxGiftCardTemplates: -1,
        maxCouponTemplates: -1,
        maxVoucherTemplates: -1,
        maxLoyaltyPrograms: -1,
        maxPromotionalProductImports: -1,
        maxPromotionalServiceImports: -1,
        maxImagesPerListing: 10,
        featuredListingAllowance: 5,
      },
      featureFlags: {
        priorityInSearch: true,
        advancedAnalytics: true,
        dedicatedSupport: true,
        allowCustomBranding: true,
        allowGroupCreation: true,
      },
      disabledNavIds: [],
    },
    isActive: true,
    purchaseEnabled: true,
    codeRedemptionEnabled: true,
    visibility: AccessPassPlanVisibility.PUBLIC,
    isSnapshot: false,
    externalPlanId: 'market-leader',
  },
];

async function seed() {
  await dataSource.initialize();
  const repo = dataSource.getRepository(AccessPassPlan);

  for (const input of plans) {
    const existing = await repo.findOne({
      where: { slug: input.slug },
      withDeleted: true,
    });
    if (existing) {
      Object.assign(existing, input, { deleted_at: null });
      await repo.save(existing);
      console.log(`Updated access pass plan "${input.slug}"`);
    } else {
      await repo.save(repo.create(input));
      console.log(`Created access pass plan "${input.slug}"`);
    }
  }

  await dataSource.destroy();
  console.log('Access pass plan seed complete.');
}

seed().catch((err) => {
  console.error('Access pass seed failed:', err);
  process.exit(1);
});
