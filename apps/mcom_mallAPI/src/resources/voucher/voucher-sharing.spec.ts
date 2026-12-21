import { BadRequestException } from '@nestjs/common';
import { VoucherService } from './voucher.service';

describe('VoucherService gifting and sharing', () => {
  const buildService = () => {
    const service = Object.create(VoucherService.prototype) as any;
    service.voucherShareRepository = {
      find: jest.fn().mockResolvedValue([]),
    };
    service.userRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: 'friend-1',
        email: 'friend@example.com',
      }),
    };
    return service;
  };

  const voucher = {
    id: 'voucher-1',
    buyer: { id: 'buyer-1' },
    owner: { id: 'merchant-1' },
    recipientEmail: null,
  };

  it('blocks a friend whose voucher share invite is pending', async () => {
    const service = buildService();
    service.voucherShareRepository.find.mockResolvedValue([
      {
        id: 'share-1',
        voucherId: 'voucher-1',
        email: 'friend@example.com',
        userId: 'friend-1',
        role: 'shared',
        status: 'pending',
      },
    ]);

    await expect(
      service.assertCanRedeemVoucher(voucher, { id: 'friend-1' }),
    ).rejects.toThrow(/accept the voucher share invitation/i);
  });

  it('allows a friend after accepting the voucher share invite', async () => {
    const service = buildService();
    service.voucherShareRepository.find.mockResolvedValue([
      {
        id: 'share-1',
        voucherId: 'voucher-1',
        email: 'friend@example.com',
        userId: 'friend-1',
        role: 'shared',
        status: 'accepted',
      },
    ]);

    await expect(
      service.assertCanRedeemVoucher(voucher, { id: 'friend-1' }),
    ).resolves.toBeUndefined();
  });

  it('rejects gifting a voucher when the product disables gifting', async () => {
    const service = buildService();
    const manager = {
      findOne: jest.fn().mockResolvedValue({
        id: 'buyer-1',
        email: 'buyer@example.com',
        firstName: 'Buyer',
        lastName: 'One',
      }),
    };
    service.findUserByEmail = jest.fn().mockResolvedValue(null);

    await expect(
      service.resolveVoucherRecipient(
        { allowGifting: false },
        'buyer-1',
        { recipientEmail: 'other@example.com', recipientName: 'Other' },
        manager,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deactivates a voucher product instead of deleting it', async () => {
    const product: any = {
      id: 'voucher-product-1',
      isEnabled: true,
      status: 'active',
      user: { id: 'owner-1' },
    };
    const service = Object.create(VoucherService.prototype) as any;
    service.voucherProductRepository = {
      findOne: jest.fn().mockResolvedValue(product),
      save: jest.fn(async (value: any) => value),
    };

    await service.deleteVoucherProduct('voucher-product-1', 'owner-1');

    expect(product.isEnabled).toBe(false);
    expect(product.status).toBe('inactive');
    expect(service.voucherProductRepository.save).toHaveBeenCalledWith(product);
  });

  it('enforces maxSharers when inviting a new friend', async () => {
    const service = Object.create(VoucherService.prototype) as any;
    service.findVoucherForShareManagement = jest.fn().mockResolvedValue({
      id: 'voucher-1',
      buyer: { id: 'buyer-1' },
      recipientEmail: null,
      voucherProduct: {
        id: 'voucher-product-1',
        name: 'Shareable voucher',
        allowSharing: true,
        maxSharers: 2,
      },
      business: { businessName: 'Test Business' },
    });
    service.userRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: 'buyer-1',
        email: 'buyer@example.com',
      }),
    };
    service.findUserByEmail = jest.fn().mockResolvedValue(null);
    service.voucherShareRepository = {
      findOne: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(2),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
    service.emailService = {
      sendInstrumentShareInvite: jest.fn().mockResolvedValue(undefined),
    };

    await expect(
      service.inviteVoucherShare('voucher-1', 'new@example.com', 'buyer-1'),
    ).rejects.toThrow(/Sharing limit reached.*2 people/i);
    expect(service.voucherShareRepository.save).not.toHaveBeenCalled();
  });

  it('enforces maxReloadAmount on voucher reloads', () => {
    const service = Object.create(VoucherService.prototype) as any;

    expect(() =>
      service.validateReloadAmountLimit(20, {
        allowReloading: true,
        maxReloadAmount: 20,
      }),
    ).not.toThrow();
    expect(() =>
      service.validateReloadAmountLimit(20.01, {
        allowReloading: true,
        maxReloadAmount: 20,
      }),
    ).toThrow(/Maximum reload amount is £20.00/);
    expect(() =>
      service.validateReloadAmountLimit(10, {
        allowReloading: false,
        maxReloadAmount: 20,
      }),
    ).toThrow(/cannot be reloaded/i);
  });

  it('stores configured reload and sharing limits on new voucher products', async () => {
    const service = buildService();
    const repository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
    (service as any).voucherProductRepository = repository;
    service.capabilityService = {
      checkPermission: jest.fn().mockResolvedValue(undefined),
    };

    const created = await service.createVoucherProduct('owner-1', {
      name: 'Limited voucher',
      fixedAmounts: [10],
      allowReloading: true,
      allowSharing: true,
      maxReloadAmount: 75,
      maxSharers: 4,
    } as any);

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        allowReloading: true,
        allowSharing: true,
        maxReloadAmount: 75,
        maxSharers: 4,
      }),
    );
    expect(created).toBe(
      (repository.create as jest.Mock).mock.results[0].value,
    );
  });

  it('allows gifting when the product enables it', async () => {
    const service = buildService();
    const manager = {
      findOne: jest.fn().mockResolvedValue({
        id: 'buyer-1',
        email: 'buyer@example.com',
        firstName: 'Buyer',
        lastName: 'One',
      }),
    };
    service.findUserByEmail = jest.fn().mockResolvedValue(null);

    const resolved = await service.resolveVoucherRecipient(
      { allowGifting: true },
      'buyer-1',
      { recipientEmail: 'Other@Example.com', recipientName: 'Other' },
      manager,
    );

    expect(resolved.isGift).toBe(true);
    expect(resolved.recipientEmail).toBe('other@example.com');
  });
});
