import { BadRequestException } from '@nestjs/common';
import { InstrumentCodeAccessService } from './instrument-code-access.service';

describe('InstrumentCodeAccessService checkout ownership guard', () => {
  const buildService = () => {
    const service = Object.create(
      InstrumentCodeAccessService.prototype,
    ) as any;
    let record: any = null;

    service.checkoutAuthorizationRepository = {
      findOne: jest.fn(async ({ where }: any) => {
        if (
          record &&
          record.instrumentType === where.instrumentType &&
          record.instrumentId === where.instrumentId &&
          record.requesterId === where.requesterId
        ) {
          return record;
        }
        return null;
      }),
      create: jest.fn((value: any) => ({ ...value })),
      save: jest.fn(async (value: any) => {
        record = value;
        return value;
      }),
    };
    const enqueueInstrumentUseOtp = jest.fn().mockResolvedValue({});
    service.emailQueueService = { enqueueInstrumentUseOtp };
    service.configService = {
      get: jest.fn().mockReturnValue(undefined),
    };

    return { service, enqueueInstrumentUseOtp, getRecord: () => record };
  };

  const requireAndVerify = async () => {
    const context = buildService();
    const requester = {
      id: 'stranger-1',
      email: 'stranger@example.com',
      firstName: 'Sam',
      lastName: 'Shopper',
    };
    const challenge = await context.service.requestCheckoutOtp({
      instrumentType: 'gift_card',
      instrumentId: 'card-1',
      requester,
      ownerId: 'owner-1',
      ownerEmail: 'owner@example.com',
      ownerName: 'Card Owner',
      instrumentLabel: 'Birthday Card',
    });
    const otp = context.enqueueInstrumentUseOtp.mock.calls[0][0].otp;
    await context.service.verifyCheckoutOtp({
      instrumentType: 'gift_card',
      instrumentId: 'card-1',
      requesterId: requester.id,
      otp,
    });
    return { ...context, requester, challenge, otp };
  };

  it('sends an OTP to the instrument owner, not the shopper', async () => {
    const context = buildService();
    const challenge = await context.service.requestCheckoutOtp({
      instrumentType: 'voucher',
      instrumentId: 'voucher-1',
      requester: {
        id: 'stranger-1',
        email: 'stranger@example.com',
        firstName: 'Sam',
        lastName: 'Shopper',
      },
      ownerId: 'owner-1',
      ownerEmail: 'Owner@Example.com',
      ownerName: 'Voucher Owner',
      instrumentLabel: 'Dinner Voucher',
    });

    expect(challenge).toEqual(
      expect.objectContaining({
        requiresOtp: true,
        emailHint: expect.stringContaining('@example.com'),
      }),
    );
    expect(challenge.emailHint).not.toContain('Owner@Example.com');
    expect(context.enqueueInstrumentUseOtp).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'owner@example.com',
        name: 'Voucher Owner',
        instrumentLabel: 'Dinner Voucher',
        requesterEmail: 'stranger@example.com',
      }),
    );
    expect(context.getRecord()).toEqual(
      expect.objectContaining({
        instrumentType: 'voucher',
        instrumentId: 'voucher-1',
        requesterId: 'stranger-1',
        ownerEmail: 'owner@example.com',
      }),
    );
  });

  it('rejects an invalid OTP and locks after repeated failures', async () => {
    const { service } = await requireAndVerify();
    // Start a fresh pending OTP for another instrument.
    const enqueueInstrumentUseOtp = service.emailQueueService
      .enqueueInstrumentUseOtp as jest.Mock;
    await service.requestCheckoutOtp({
      instrumentType: 'gift_card',
      instrumentId: 'card-2',
      requester: { id: 'stranger-1', email: 'stranger@example.com' },
      ownerEmail: 'owner@example.com',
      ownerId: 'owner-1',
    });
    expect(enqueueInstrumentUseOtp).toHaveBeenCalled();

    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(
        service.verifyCheckoutOtp({
          instrumentType: 'gift_card',
          instrumentId: 'card-2',
          requesterId: 'stranger-1',
          otp: '000000',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(
      service.verifyCheckoutOtp({
        instrumentType: 'gift_card',
        instrumentId: 'card-2',
        requesterId: 'stranger-1',
        otp: '111111',
      }),
    ).rejects.toThrow(/too many/i);
  });

  it('caches the approval only for the shopper who verified it', async () => {
    const { service, requester, otp } = await requireAndVerify();

    expect(otp).toMatch(/^\d{6}$/);
    await expect(
      service.hasValidCheckoutVerification(
        'gift_card',
        'card-1',
        requester.id,
      ),
    ).resolves.toBe(true);
    await expect(
      service.hasValidCheckoutVerification(
        'gift_card',
        'card-1',
        'someone-else',
      ),
    ).resolves.toBe(false);
    expect((service.checkoutAuthorizationRepository.save as jest.Mock).mock
      .calls.length).toBeGreaterThanOrEqual(2);
  });

  it('marks the verified authorisation as used with the order id and amount', async () => {
    const context = buildService();
    const requester = {
      id: 'stranger-1',
      email: 'stranger@example.com',
    };
    await context.service.requestCheckoutOtp({
      instrumentType: 'gift_card',
      instrumentId: 'card-1',
      requester,
      ownerEmail: 'owner@example.com',
    });
    const otp = context.enqueueInstrumentUseOtp.mock.calls[0][0].otp;
    await context.service.verifyCheckoutOtp({
      instrumentType: 'gift_card',
      instrumentId: 'card-1',
      requesterId: requester.id,
      otp,
    });

    const liveRecord = context.getRecord();
    const managerRepo = {
      findOne: jest.fn(async () => liveRecord),
      save: jest.fn(async (value: any) => value),
    };
    await context.service.markCheckoutUsed(
      {
        instrumentType: 'gift_card',
        instrumentId: 'card-1',
        requesterId: requester.id,
        orderId: 'order-123',
        amount: 12.5,
      },
      { getRepository: () => managerRepo },
    );

    expect(managerRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-123',
        usedAmount: 12.5,
        usedAt: expect.any(Date),
      }),
    );
  });
});
