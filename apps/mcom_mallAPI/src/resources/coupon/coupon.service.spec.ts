import { BadRequestException } from '@nestjs/common';
import { CouponProductService } from './coupon-product.service';
import { CouponService } from './coupon.service';

/**
 * Regression guard for the checkout blocker:
 * `relations: [...]` + `pessimistic_write` makes TypeORM emit `FOR UPDATE` on
 * the nullable side of a LEFT JOIN, which Postgres rejects. The redemption
 * helpers must lock the base row first and load relations afterwards.
 */
describe('CouponService locked redemption reads', () => {
  const service = Object.create(CouponService.prototype) as CouponService;

  it('locks the coupon row without joins, then loads relations', async () => {
    const locked = { id: 'coupon-1', code: 'SAVE10' };
    const loaded = { ...locked, campaign: null, business: null };
    const findOne = jest
      .fn()
      .mockResolvedValueOnce(locked)
      .mockResolvedValueOnce(loaded);
    const repo = { findOne };

    const result = await (service as any).lockAndLoadCoupon(repo, 'SAVE10');

    expect(result).toBe(loaded);
    expect(findOne).toHaveBeenNthCalledWith(1, {
      where: { code: 'SAVE10' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(findOne.mock.calls[0][0]).not.toHaveProperty('relations');
    expect(findOne).toHaveBeenNthCalledWith(2, {
      where: { id: 'coupon-1' },
      relations: ['campaign', 'business', 'business.user'],
    });
  });

  it('returns null when the coupon does not exist', async () => {
    const repo = { findOne: jest.fn().mockResolvedValue(null) };
    await expect(
      (service as any).lockAndLoadCoupon(repo, 'MISSING'),
    ).resolves.toBeNull();
  });
});

describe('CouponService legacy coupon products', () => {
  it('retires coupon-product purchases when ledger consolidation is enabled', () => {
    const service = Object.create(CouponService.prototype) as CouponService;
    (service as any).featureFlags = {
      isLedgerConsolidationEnabled: () => true,
    };

    expect(() =>
      (service as any).assertLegacyCouponProductsDisabled(),
    ).toThrow(BadRequestException);
  });

  it('keeps coupon-product purchases when consolidation is off', () => {
    const service = Object.create(CouponService.prototype) as CouponService;
    (service as any).featureFlags = {
      isLedgerConsolidationEnabled: () => false,
    };

    expect(() =>
      (service as any).assertLegacyCouponProductsDisabled(),
    ).not.toThrow();
  });
});

describe('CouponProductService deactivation', () => {
  it('deactivates a coupon product instead of deleting it', async () => {
    const service = Object.create(CouponProductService.prototype) as any;
    const product: any = {
      id: 'coupon-product-1',
      isEnabled: true,
      user: { id: 'owner-1' },
    };
    service.couponProductRepository = {
      findOne: jest.fn().mockResolvedValue(product),
      save: jest.fn(async (value: any) => value),
    };

    await service.remove('coupon-product-1', { id: 'owner-1' });

    expect(product.isEnabled).toBe(false);
    expect(service.couponProductRepository.save).toHaveBeenCalledWith(product);
  });

  it('stores a configured maxReloadAmount on new coupon products', async () => {
    const service = Object.create(CouponProductService.prototype) as any;
    service.couponProductRepository = {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
    service.capabilityService = {
      checkPermission: jest.fn().mockResolvedValue(undefined),
    };

    const created = await service.create(
      {
        name: 'Limited coupon',
        fixedAmounts: [10],
        allowReloading: true,
        maxReloadAmount: 75,
      },
      { id: 'owner-1', role: 'owner' },
    );

    expect(created).toEqual(
      expect.objectContaining({
        allowReloading: true,
        maxReloadAmount: 75,
      }),
    );
  });

  it('enforces maxReloadAmount on coupon reloads', () => {
    const service = Object.create(CouponService.prototype) as any;

    expect(() =>
      service.validateReloadAmountLimit({ maxReloadAmount: 20 }, 20),
    ).not.toThrow();
    expect(() =>
      service.validateReloadAmountLimit({ maxReloadAmount: 20 }, 20.01),
    ).toThrow(/Maximum reload amount is £20.00/);
  });
});
