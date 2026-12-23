import { ForbiddenException } from '@nestjs/common';
import { GiftCardService } from './gift-card.service';

describe('GiftCardService checkout ownership guard', () => {
  const baseCard: any = {
    id: 'card-1',
    code: 'GC12345678901234',
    ownerId: 'owner-1',
    purchaserId: 'buyer-1',
    recipientEmail: 'buyer@example.com',
    currentBalance: 25,
    initialBalance: 25,
    currency: 'GBP',
    isActive: true,
    expiryDate: null,
    templateId: 'template-1',
    purchaseBusinessId: null,
    template: { id: 'template-1', name: 'Birthday Card' },
    purchaser: {
      id: 'buyer-1',
      email: 'buyer@example.com',
      firstName: 'Bea',
      lastName: 'Buyer',
    },
    shares: [],
  };

  const buildService = (options: {
    card?: any;
    shares?: any[];
    otpAuthorized?: boolean;
  } = {}) => {
    const card = options.card ?? baseCard;
    const service = Object.create(GiftCardService.prototype) as any;

    const users: Record<string, any> = {
      'buyer-1': {
        id: 'buyer-1',
        email: 'buyer@example.com',
        isActive: true,
        centralDeletedAt: null,
      },
      'stranger-1': {
        id: 'stranger-1',
        email: 'stranger@example.com',
        isActive: true,
        centralDeletedAt: null,
      },
      'owner-1': {
        id: 'owner-1',
        email: 'owner@example.com',
        isActive: true,
        centralDeletedAt: null,
      },
    };
    const userRepo = {
      findOne: jest.fn(async ({ where }: any) => users[where?.id] ?? null),
    };

    service.giftCardRepository = {
      findOne: jest.fn().mockResolvedValue(card),
      manager: { getRepository: jest.fn().mockReturnValue(userRepo) },
    };
    service.giftCardShareRepository = {
      find: jest.fn().mockResolvedValue(options.shares ?? []),
    };
    service.templateRepository = {
      findOne: jest.fn().mockResolvedValue({ ownerId: 'owner-1' }),
    };
    service.businessRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: 'business-1',
        status: 'published',
        centralDeletedAt: null,
        user: {
          id: 'owner-1',
          isActive: true,
          centralDeletedAt: null,
        },
      }),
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
    return { service, userRepo };
  };

  it('returns the balance immediately when the card belongs to the shopper', async () => {
    const { service } = buildService();
    const result = await service.requestGiftCardCheckoutBalance(
      baseCard.code,
      { id: 'buyer-1', email: 'buyer@example.com' },
    );

    expect(result).toEqual(
      expect.objectContaining({
        requiresOtp: false,
        currentBalance: 25,
        initialBalance: 25,
      }),
    );
    expect(
      service.instrumentCodeAccessService.requestCheckoutOtp,
    ).not.toHaveBeenCalled();
  });

  it('sends an OTP to the card owner instead of revealing the balance to a non-owner', async () => {
    const { service } = buildService();
    const result = await service.requestGiftCardCheckoutBalance(
      baseCard.code,
      { id: 'stranger-1', email: 'stranger@example.com' },
    );

    expect(result).toEqual(
      expect.objectContaining({ requiresOtp: true }),
    );
    expect(result).not.toHaveProperty('currentBalance');
    expect(
      service.instrumentCodeAccessService.requestCheckoutOtp,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        instrumentType: 'gift_card',
        instrumentId: 'card-1',
        ownerId: 'buyer-1',
        ownerEmail: 'buyer@example.com',
        instrumentLabel: 'Birthday Card',
      }),
    );
  });

  it('reveals the balance after verifying the owner OTP', async () => {
    const { service } = buildService();
    const result = await service.verifyGiftCardCheckoutBalance(
      baseCard.code,
      '123456',
      { id: 'stranger-1' },
    );

    expect(result).toEqual(
      expect.objectContaining({
        requiresOtp: false,
        currentBalance: 25,
      }),
    );
    expect(
      service.instrumentCodeAccessService.verifyCheckoutOtp,
    ).toHaveBeenCalledWith({
      instrumentType: 'gift_card',
      instrumentId: 'card-1',
      requesterId: 'stranger-1',
      otp: '123456',
    });
  });

  it('blocks a non-owner redemption without OTP verification and allows it with owner approval', async () => {
    const shares = [
      {
        id: 'share-1',
        giftCardId: 'card-1',
        email: 'friend@example.com',
        userId: 'friend-1',
        role: 'shared',
        status: 'accepted',
      },
    ];
    const blocked = buildService({ shares, otpAuthorized: false });
    await expect(
      blocked.service.assertRedemptionOwnership(baseCard, {
        businessId: 'business-1',
        userId: 'stranger-1',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const allowed = buildService({ shares, otpAuthorized: true });
    await expect(
      allowed.service.assertRedemptionOwnership(baseCard, {
        businessId: 'business-1',
        userId: 'stranger-1',
      }),
    ).resolves.toBeUndefined();
  });
});
