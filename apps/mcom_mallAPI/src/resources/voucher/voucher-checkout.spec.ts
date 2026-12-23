import { ForbiddenException } from '@nestjs/common';
import { VoucherService } from './voucher.service';

describe('VoucherService checkout ownership guard', () => {
  const baseVoucher: any = {
    id: 'voucher-1',
    code: 'VOUCHER12345',
    status: 'unredeemed',
    balance: 30,
    initialValue: 30,
    expiresAt: null,
    recipientEmail: 'buyer@example.com',
    voucherProduct: {
      id: 'product-1',
      name: 'Dinner Voucher',
      allowPartialRedemption: true,
    },
    buyer: {
      id: 'buyer-1',
      email: 'buyer@example.com',
      firstName: 'Bea',
      lastName: 'Buyer',
    },
    owner: {
      id: 'merchant-1',
      email: 'merchant@example.com',
      firstName: 'Mer',
      lastName: 'Chant',
    },
    shares: [],
  };

  const buildService = (options: {
    voucher?: any;
    shares?: any[];
    otpAuthorized?: boolean;
  } = {}) => {
    const voucher = options.voucher ?? baseVoucher;
    const service = Object.create(VoucherService.prototype) as any;

    service.voucherRepository = {
      findOne: jest.fn().mockResolvedValue(voucher),
    };
    service.voucherShareRepository = {
      find: jest.fn().mockResolvedValue(options.shares ?? []),
    };
    service.userRepository = {
      findOne: jest.fn(async ({ where }: any) => {
        if (where?.id === 'stranger-1') {
          return { id: 'stranger-1', email: 'stranger@example.com' };
        }
        return null;
      }),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      })),
    };
    service.instrumentCodeAccessService = {
      requestCheckoutOtp: jest.fn().mockResolvedValue({
        requiresOtp: true,
        emailHint: 'bu***@example.com',
        expiresInSeconds: 600,
        message: 'OTP sent to the owner.',
      }),
      verifyCheckoutOtp: jest.fn().mockResolvedValue(undefined),
      hasValidCheckoutVerification: jest
        .fn()
        .mockResolvedValue(Boolean(options.otpAuthorized)),
    };
    return { service };
  };

  it('returns the voucher balance without OTP when the shopper is the buyer or recipient', async () => {
    const { service } = buildService();
    const result = await service.requestVoucherCheckoutBalance(
      baseVoucher.code,
      {
        id: 'buyer-1',
        email: 'buyer@example.com',
        role: 'customer',
      },
    );

    expect(result).toEqual(
      expect.objectContaining({
        requiresOtp: false,
        balance: 30,
        code: baseVoucher.code,
      }),
    );
    expect(
      service.instrumentCodeAccessService.requestCheckoutOtp,
    ).not.toHaveBeenCalled();
  });

  it('sends an OTP to the owner when the voucher does not belong to the shopper', async () => {
    const { service } = buildService();
    const result = await service.requestVoucherCheckoutBalance(
      baseVoucher.code,
      {
        id: 'stranger-1',
        email: 'stranger@example.com',
        role: 'customer',
      },
    );

    expect(result).toEqual(
      expect.objectContaining({ requiresOtp: true }),
    );
    expect(result).not.toHaveProperty('balance');
    expect(
      service.instrumentCodeAccessService.requestCheckoutOtp,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        instrumentType: 'voucher',
        instrumentId: 'voucher-1',
        ownerId: 'buyer-1',
        ownerEmail: 'buyer@example.com',
        instrumentLabel: 'Dinner Voucher',
      }),
    );
  });

  it('returns the balance after verifying the owner OTP', async () => {
    const { service } = buildService();
    const result = await service.verifyVoucherCheckoutBalance(
      baseVoucher.code,
      '654321',
      { id: 'stranger-1' },
    );

    expect(result).toEqual(
      expect.objectContaining({ requiresOtp: false, balance: 30 }),
    );
    expect(
      service.instrumentCodeAccessService.verifyCheckoutOtp,
    ).toHaveBeenCalledWith({
      instrumentType: 'voucher',
      instrumentId: 'voucher-1',
      requesterId: 'stranger-1',
      otp: '654321',
    });
  });

  it('blocks a non-owner redemption without OTP approval and allows it after approval', async () => {
    const blocked = buildService({ otpAuthorized: false });
    await expect(
      blocked.service.assertCanRedeemVoucher(baseVoucher, {
        id: 'stranger-1',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const allowed = buildService({ otpAuthorized: true });
    await expect(
      allowed.service.assertCanRedeemVoucher(baseVoucher, {
        id: 'stranger-1',
      }),
    ).resolves.toBeUndefined();
  });

});
