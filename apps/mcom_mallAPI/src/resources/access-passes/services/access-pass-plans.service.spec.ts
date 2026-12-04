import { ConflictException } from '@nestjs/common';
import {
  AccessPassPlansService,
  normalizeAccessPassConfiguration,
} from './access-pass-plans.service';
import { AccessPassPlanVisibility } from '../entities/access-pass-plan.entity';

const baseConfig = {
  quotas: {
    allowProductListing: true,
    allowServiceListing: true,
    maxProducts: 5,
    maxServices: 5,
    maxGiftCardTemplates: 1,
    maxCouponTemplates: 1,
    maxLoyaltyPrograms: 0,
    maxImagesPerListing: 3,
    featuredListingAllowance: 0,
  },
  featureFlags: {
    priorityInSearch: false,
    advancedAnalytics: true,
    dedicatedSupport: false,
    allowCustomBranding: false,
    allowGroupCreation: false,
  },
};

function serviceWith(repo: Record<string, jest.Mock>) {
  return new AccessPassPlansService(repo as any);
}

describe('AccessPassPlansService', () => {
  it('drops unknown configuration keys and defaults disabled nav ids', () => {
    const normalized = normalizeAccessPassConfiguration({
      ...baseConfig,
      disabledNavIds: undefined,
      unexpected: 'ignored',
    } as any);

    expect(normalized.disabledNavIds).toEqual([]);
    expect((normalized as any).unexpected).toBeUndefined();
    expect(normalized.quotas.maxProducts).toBe(5);
  });

  it('rejects a duplicate slug, including a soft-deleted one', async () => {
    const repo = {
      findOne: jest.fn().mockResolvedValue({ id: 'existing' }),
    };
    const service = serviceWith(repo);

    await expect(
      service.create({
        name: 'Summer Boost',
        slug: 'summer-boost',
        price: 0,
        durationDays: 30,
        configuration: baseConfig as any,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('creates a plan with normalized visibility and snapshot fields', async () => {
    const repo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ ...value, id: 'plan-1' })),
    };
    const service = serviceWith(repo);

    const saved = await service.create({
      name: 'Summer Boost',
      slug: 'summer-boost',
      price: 0,
      durationDays: 30,
      configuration: baseConfig as any,
    });

    expect(saved.visibility).toBe(AccessPassPlanVisibility.PUBLIC);
    expect(saved.isSnapshot).toBe(false);
    expect(saved.purchaseEnabled).toBe(true);
    expect(saved.codeRedemptionEnabled).toBe(true);
    expect(saved.configuration.disabledNavIds).toEqual([]);
  });

  it('deactivation stops purchase and redemption without deleting the plan', async () => {
    const plan = {
      id: 'plan-1',
      slug: 'summer-boost',
      name: 'Summer Boost',
      isActive: true,
      purchaseEnabled: true,
      codeRedemptionEnabled: true,
    };
    const repo = {
      findOne: jest.fn().mockResolvedValue(plan),
      save: jest.fn(async (value) => value),
    };
    const service = serviceWith(repo);

    const saved = await service.deactivate('plan-1');

    expect(saved.isActive).toBe(false);
    expect(saved.purchaseEnabled).toBe(false);
    expect(saved.codeRedemptionEnabled).toBe(false);
  });
});
