import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { GiftCardService } from './gift-card.service';

describe('GiftCardService gifting and sharing', () => {
  const buildService = () => {
    const service = Object.create(GiftCardService.prototype) as any;
    service.giftCardShareRepository = {
      find: jest.fn().mockResolvedValue([]),
    };
    service.giftCardRepository = {
      findOne: jest.fn(),
      manager: {
        getRepository: jest.fn().mockReturnValue({
          findOne: jest.fn().mockResolvedValue({
            id: 'friend-1',
            email: 'friend@example.com',
            isActive: true,
            centralDeletedAt: null,
          }),
        }),
      },
    };
    service.businessRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: 'business-1',
        status: 'published',
        centralDeletedAt: null,
        user: { id: 'owner-1', isActive: true, centralDeletedAt: null },
      }),
    };
    service.templateRepository = {
      findOne: jest.fn().mockResolvedValue({ ownerId: 'owner-1' }),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
    service.capabilityService = {
      checkPermission: jest.fn().mockResolvedValue(undefined),
    };
    return service;
  };

  const card = {
    id: 'card-1',
    ownerId: 'owner-1',
    purchaserId: 'buyer-1',
    recipientEmail: null,
    templateId: 'template-1',
    purchaseBusinessId: 'business-1',
  };

  it('blocks a friend whose share invite is still pending', async () => {
    const service = buildService();
    service.giftCardShareRepository.find.mockResolvedValue([
      {
        id: 'share-1',
        giftCardId: 'card-1',
        email: 'friend@example.com',
        userId: 'friend-1',
        role: 'shared',
        status: 'pending',
      },
    ]);

    await expect(
      service.assertRedemptionOwnership(card, {
        businessId: 'business-1',
        userId: 'friend-1',
      }),
    ).rejects.toThrow(/accept the share invitation/i);
  });

  it('allows a friend after accepting the share invite', async () => {
    const service = buildService();
    service.giftCardShareRepository.find.mockResolvedValue([
      {
        id: 'share-1',
        giftCardId: 'card-1',
        email: 'friend@example.com',
        userId: 'friend-1',
        role: 'shared',
        status: 'accepted',
      },
    ]);

    await expect(
      service.assertRedemptionOwnership(card, {
        businessId: 'business-1',
        userId: 'friend-1',
      }),
    ).resolves.toBeUndefined();
  });

  it('always allows the purchaser and the gift recipient', async () => {
    const service = buildService();
    service.giftCardShareRepository.find.mockResolvedValue([
      {
        id: 'share-recipient',
        giftCardId: 'card-1',
        email: 'recipient@example.com',
        userId: 'recipient-1',
        role: 'recipient',
        status: 'accepted',
      },
    ]);

    await expect(
      service.assertRedemptionOwnership(card, {
        businessId: 'business-1',
        userId: 'buyer-1',
      }),
    ).resolves.toBeUndefined();

    service.giftCardRepository.manager.getRepository.mockReturnValue({
      findOne: jest.fn().mockResolvedValue({
        id: 'recipient-1',
        email: 'recipient@example.com',
        isActive: true,
        centralDeletedAt: null,
      }),
    });

    await expect(
      service.assertRedemptionOwnership(card, {
        businessId: 'business-1',
        userId: 'recipient-1',
      }),
    ).resolves.toBeUndefined();
  });

  it('does not allow sharing when the template disables it', async () => {
    const service = buildService();
    service.giftCardRepository.findOne.mockResolvedValue({
      id: 'card-1',
      purchaserId: 'buyer-1',
      ownerId: 'owner-1',
      template: { id: 'template-1', allowSharing: false },
    });

    await expect(
      service.inviteGiftCardShare('card-1', 'newfriend@example.com', 'buyer-1'),
    ).rejects.toThrow(/Sharing is not enabled/i);
  });

  it('derives the logo from the business instead of the request payload', async () => {
    const service = buildService();
    service.businessRepository.findOne.mockResolvedValue({
      id: 'business-1',
      logoUrl: 'https://cdn.example.com/business-logo.png',
      user: { id: 'owner-1', profilePictureUrl: null },
    });

    const created = await service.createTemplate(
      {
        name: 'Store card',
        allowCustomAmount: false,
        logoUrl: 'https://evil.example.com/fake.png',
      },
      'owner-1',
    );

    expect(created.logoUrl).toBe(
      'https://cdn.example.com/business-logo.png',
    );
  });

  it('deactivates a gift card template instead of deleting it', async () => {
    const service = buildService();
    const template = { id: 'template-1', isActive: true, ownerId: 'owner-1' };
    service.findTemplateByIdForOwner = jest.fn().mockResolvedValue(template);
    service.templateRepository.save = jest.fn(async (value: any) => value);

    await service.deleteTemplate('template-1', 'owner-1');

    expect(template.isActive).toBe(false);
    expect(service.templateRepository.save).toHaveBeenCalledWith(template);
  });

  it('enforces maxSharers when inviting a new friend', async () => {
    const service = buildService();
    service.findCardForShareManagement = jest.fn().mockResolvedValue({
      id: 'card-1',
      purchaserId: 'buyer-1',
      recipientEmail: null,
      template: {
        id: 'template-1',
        name: 'Shareable card',
        allowSharing: true,
        maxSharers: 2,
      },
      purchaseBusiness: { businessName: 'Test Business' },
    });
    service.findUserByEmail = jest.fn().mockResolvedValue(null);
    service.dataSource = {
      manager: {
        findOne: jest.fn().mockResolvedValue({
          id: 'buyer-1',
          email: 'buyer@example.com',
        }),
      },
    };
    service.giftCardShareRepository.findOne = jest.fn().mockResolvedValue(null);
    service.giftCardShareRepository.count = jest.fn().mockResolvedValue(2);
    service.giftCardShareRepository.create = jest.fn((value) => value);
    service.giftCardShareRepository.save = jest.fn(async (value) => value);
    service.emailService = {
      sendInstrumentShareInvite: jest.fn().mockResolvedValue(undefined),
    };

    await expect(
      service.inviteGiftCardShare('card-1', 'new@example.com', 'buyer-1'),
    ).rejects.toThrow(/Sharing limit reached.*2 people/i);
    expect(service.giftCardShareRepository.save).not.toHaveBeenCalled();
  });

  it('enforces maxReloadAmount on gift card reloads', () => {
    const service = buildService();

    expect(() =>
      service.validateReloadAmountLimit(25, {
        allowReloading: true,
        maxReloadAmount: 25,
      }),
    ).not.toThrow();
    expect(() =>
      service.validateReloadAmountLimit(25.01, {
        allowReloading: true,
        maxReloadAmount: 25,
      }),
    ).toThrow(/Maximum reload amount is £25.00/);
    expect(() =>
      service.validateReloadAmountLimit(10, {
        allowReloading: false,
        maxReloadAmount: 25,
      }),
    ).toThrow(/cannot be reloaded/i);
  });

  it('stores configured reload and sharing limits on new templates', async () => {
    const service = buildService();

    const created = await service.createTemplate(
      {
        name: 'Limited card',
        allowCustomAmount: false,
        allowReloading: true,
        allowSharing: true,
        maxReloadAmount: 75,
        maxSharers: 4,
      },
      'owner-1',
    );

    expect(created.maxReloadAmount).toBe(75);
    expect(created.maxSharers).toBe(4);
  });

  it('rejects gifting to another email when gifting is disabled', async () => {
    const service = buildService();
    const manager = {
      findOne: jest.fn().mockResolvedValue({
        id: 'buyer-1',
        email: 'buyer@example.com',
        firstName: 'Buyer',
        lastName: 'One',
      }),
    };

    await expect(
      service.resolvePurchaseRecipient(
        { allowGifting: false },
        'buyer-1',
        { recipientEmail: 'other@example.com', recipientName: 'Other' },
        manager,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
