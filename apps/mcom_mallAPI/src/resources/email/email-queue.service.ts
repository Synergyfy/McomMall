import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  EmailQueue,
  EmailQueueStatus,
  EmailQueueType,
} from './entities/email-queue.entity';
import { EmailService } from './email.service';
import { GiftCard, GiftCardDeliveryStatus } from '../gift-card/entities/gift-card.entity';
import { Voucher, VoucherStatus } from '../voucher/entities/voucher.entity';
import { Order } from '../order/entities/order.entity';
import { PaymentMethod } from '../order/entities/order-payment.entity';
import { OrderStatus } from '../order/enums/order-status.enum';
import { maskInstrumentCode } from '../../common/utils/instrument-code.util';
import { OrderReceiptContext } from './email-templates';

/** A `processing` row older than this is assumed abandoned and may be retried. */
const PROCESSING_STALE_MS = 2 * 60_000;
const MAX_BACKOFF_MINUTES = 60;

function isUniqueViolation(err: any): boolean {
  return err?.code === '23505' || err?.driverError?.code === '23505';
}

@Injectable()
export class EmailQueueService {
  private readonly logger = new Logger(EmailQueueService.name);
  private kickScheduled = false;

  constructor(
    @InjectRepository(EmailQueue)
    private readonly queue: Repository<EmailQueue>,
    @InjectRepository(GiftCard)
    private readonly giftCardRepository: Repository<GiftCard>,
    @InjectRepository(Voucher)
    private readonly voucherRepository: Repository<Voucher>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    private readonly emailService: EmailService,
  ) {}

  /* ---------------------------------------------------------------------- */
  /* Enqueue helpers                                                        */
  /* ---------------------------------------------------------------------- */

  async enqueueGiftCardDelivery(input: {
    giftCardId: string;
    recipientEmail: string;
    scheduledAt?: Date;
    force?: boolean;
  }): Promise<EmailQueue | null> {
    const recipientEmail = input.recipientEmail?.trim().toLowerCase();
    if (!recipientEmail) return null;
    const dedupeKey = input.force
      ? `gift-card:${input.giftCardId}:delivery:resend:${Date.now()}`
      : `gift-card:${input.giftCardId}:delivery`;
    return this.enqueue({
      type: EmailQueueType.GIFT_CARD_DELIVERY,
      recipientEmail,
      dedupeKey,
      payload: { giftCardId: input.giftCardId },
      scheduledAt: input.scheduledAt ?? new Date(),
    });
  }

  async enqueueVoucherDelivery(input: {
    voucherId: string;
    recipientEmail: string;
    scheduledAt?: Date;
    force?: boolean;
  }): Promise<EmailQueue | null> {
    const recipientEmail = input.recipientEmail?.trim().toLowerCase();
    if (!recipientEmail) return null;
    const dedupeKey = input.force
      ? `voucher:${input.voucherId}:delivery:resend:${Date.now()}`
      : `voucher:${input.voucherId}:delivery`;
    return this.enqueue({
      type: EmailQueueType.VOUCHER_DELIVERY,
      recipientEmail,
      dedupeKey,
      payload: { voucherId: input.voucherId },
      scheduledAt: input.scheduledAt ?? new Date(),
    });
  }

  async enqueueInstrumentShareInvite(input: {
    to: string;
    inviterName?: string;
    inviterEmail?: string;
    instrumentType: 'gift card' | 'voucher';
    instrumentName?: string;
    businessName?: string;
    acceptUrl: string;
    dedupeKey?: string;
  }): Promise<EmailQueue | null> {
    const to = input.to?.trim().toLowerCase();
    if (!to) return null;
    return this.enqueue({
      type: EmailQueueType.INSTRUMENT_SHARE_INVITE,
      recipientEmail: to,
      dedupeKey:
        input.dedupeKey ??
        `share-invite:${input.instrumentType}:${to}:${Date.now()}`,
      payload: {
        context: {
          to,
          inviterName: input.inviterName,
          inviterEmail: input.inviterEmail,
          instrumentType: input.instrumentType,
          instrumentName: input.instrumentName,
          businessName: input.businessName,
          acceptUrl: input.acceptUrl,
        },
      },
      scheduledAt: new Date(),
    });
  }

  async enqueueCodeRevealOtp(input: {
    to: string;
    name?: string;
    otp: string;
    expiresInMinutes: number;
    instrumentLabel?: string;
  }): Promise<EmailQueue | null> {
    const to = input.to?.trim().toLowerCase();
    if (!to) return null;
    return this.enqueue({
      type: EmailQueueType.INSTRUMENT_CODE_OTP,
      recipientEmail: to,
      dedupeKey: `code-otp:${to}:${Date.now()}`,
      payload: {
        to,
        name: input.name,
        otp: input.otp,
        expiresInMinutes: input.expiresInMinutes,
        instrumentLabel: input.instrumentLabel,
      },
      scheduledAt: new Date(),
    });
  }

  async enqueueInstrumentUseOtp(input: {
    to: string;
    name?: string;
    otp: string;
    expiresInMinutes: number;
    instrumentLabel?: string;
    requesterName?: string;
    requesterEmail?: string;
  }): Promise<EmailQueue | null> {
    const to = input.to?.trim().toLowerCase();
    if (!to) return null;
    return this.enqueue({
      type: EmailQueueType.INSTRUMENT_USE_OTP,
      recipientEmail: to,
      dedupeKey: `instrument-use-otp:${to}:${Date.now()}:${Math.random()
        .toString(36)
        .slice(2, 10)}`,
      payload: {
        to,
        name: input.name,
        otp: input.otp,
        expiresInMinutes: input.expiresInMinutes,
        instrumentLabel: input.instrumentLabel,
        requesterName: input.requesterName,
        requesterEmail: input.requesterEmail,
      },
      scheduledAt: new Date(),
    });
  }

  async enqueueOrderReceipt(input: {
    orderId: string;
    to?: string;
    dedupeKey?: string;
  }): Promise<EmailQueue | null> {
    if (!input?.orderId) return null;
    let to = input.to?.trim().toLowerCase();
    if (!to) {
      const order = await this.orderRepository.findOne({
        where: { id: input.orderId },
        relations: ['user'],
      });
      to = order?.user?.email?.trim().toLowerCase();
    }
    if (!to) return null;
    return this.enqueue({
      type: EmailQueueType.ORDER_RECEIPT,
      recipientEmail: to,
      dedupeKey: input.dedupeKey ?? `order-receipt:${input.orderId}`,
      payload: { orderId: input.orderId },
      scheduledAt: new Date(),
    });
  }

  async enqueue(input: {
    type: EmailQueueType;
    recipientEmail: string;
    payload: Record<string, any>;
    scheduledAt?: Date;
    dedupeKey?: string | null;
    maxAttempts?: number;
  }): Promise<EmailQueue | null> {
    try {
      const row = this.queue.create({
        type: input.type,
        recipientEmail: input.recipientEmail,
        dedupeKey: input.dedupeKey ?? null,
        payload: input.payload,
        status: EmailQueueStatus.PENDING,
        attempts: 0,
        maxAttempts: input.maxAttempts ?? 5,
        nextAttemptAt: input.scheduledAt ?? new Date(),
        sentAt: null,
        lastError: null,
      });
      const saved = await this.queue.save(row);
      if (new Date(saved.nextAttemptAt).getTime() <= Date.now() + 1000) {
        this.kick();
      }
      return saved;
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      if (!input.dedupeKey) return null;
      return this.queue.findOne({ where: { dedupeKey: input.dedupeKey } });
    }
  }

  /**
   * Process due rows in the background without blocking the API response.
   */
  private kick(): void {
    if (this.kickScheduled) return;
    this.kickScheduled = true;
    setImmediate(() => {
      this.kickScheduled = false;
      this.drainPending().catch((err) => {
        this.logger.error(
          `Email queue background run failed: ${err?.message || err}`,
        );
      });
    });
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron(): Promise<void> {
    try {
      const processed = await this.drainPending();
      if (processed > 0) {
        this.logger.log(`Processed ${processed} queued email(s)`);
      }
    } catch (err: any) {
      this.logger.error(`Email queue worker failed: ${err?.message || err}`);
    }
  }

  private async drainPending(limit = 25): Promise<number> {
    let total = 0;
    for (let batch = 0; batch < 10; batch++) {
      const processed = await this.processPending(limit);
      total += processed;
      if (processed < limit) break;
    }
    return total;
  }

  async processPending(limit = 25): Promise<number> {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - PROCESSING_STALE_MS);

    const rows = await this.queue
      .createQueryBuilder('queue')
      .where(
        '(queue.status = :pending AND queue.nextAttemptAt <= :now) OR (queue.status = :processing AND queue.updated_at < :staleBefore)',
        {
          pending: EmailQueueStatus.PENDING,
          processing: EmailQueueStatus.PROCESSING,
          now,
          staleBefore,
        },
      )
      .orderBy('queue.nextAttemptAt', 'ASC')
      .take(limit)
      .getMany();

    let processed = 0;
    for (const row of rows) {
      const claim = await this.queue
        .createQueryBuilder()
        .update(EmailQueue)
        .set({ status: EmailQueueStatus.PROCESSING })
        .where('id = :id', { id: row.id })
        .andWhere('status = :status', { status: row.status })
        .execute();

      if (!claim.affected) continue;

      try {
        await this.dispatch(row);
        await this.queue.update(row.id, {
          status: EmailQueueStatus.SENT,
          sentAt: new Date(),
          lastError: null,
        });
        processed += 1;
      } catch (err: any) {
        const attempts = row.attempts + 1;
        const failed = attempts >= row.maxAttempts;
        const backoffMinutes = Math.min(
          MAX_BACKOFF_MINUTES,
          Math.pow(2, attempts),
        );
        await this.queue.update(row.id, {
          status: failed ? EmailQueueStatus.FAILED : EmailQueueStatus.PENDING,
          attempts,
          lastError: String(err?.message || err).slice(0, 2000),
          nextAttemptAt: failed
            ? row.nextAttemptAt
            : new Date(Date.now() + backoffMinutes * 60_000),
        });
        this.logger.warn(
          `Email queue row ${row.id} (${row.type}) attempt ${attempts} failed: ${
            err?.message || err
          }`,
        );
      }
    }

    return processed;
  }

  private async dispatch(row: EmailQueue): Promise<void> {
    switch (row.type) {
      case EmailQueueType.GIFT_CARD_DELIVERY:
        return this.dispatchGiftCardDelivery(row);
      case EmailQueueType.VOUCHER_DELIVERY:
        return this.dispatchVoucherDelivery(row);
      case EmailQueueType.INSTRUMENT_SHARE_INVITE: {
        const context = (row.payload as any)?.context;
        if (!context?.to) return;
        await this.emailService.sendInstrumentShareInvite(context);
        return;
      }
      case EmailQueueType.INSTRUMENT_CODE_OTP: {
        const payload = row.payload as any;
        if (!payload?.to || !payload?.otp) return;
        await this.emailService.sendCodeRevealOtp(payload);
        return;
      }
      case EmailQueueType.INSTRUMENT_USE_OTP: {
        const payload = row.payload as any;
        if (!payload?.to || !payload?.otp) return;
        await this.emailService.sendInstrumentUseOtp(payload);
        return;
      }
      case EmailQueueType.ORDER_RECEIPT:
        return this.dispatchOrderReceipt(row);
      default:
        throw new Error(`Unknown email queue type: ${row.type}`);
    }
  }

  private async dispatchOrderReceipt(row: EmailQueue): Promise<void> {
    const orderId = (row.payload as any)?.orderId;
    if (!orderId) return;

    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: [
        'user',
        'items',
        'items.product',
        'payment',
        'shippingAddress',
        'appliedOffer',
        'productServiceBookings',
        'productServiceBookings.serviceBooking',
        'productServiceBookings.serviceBooking.service',
      ],
    });
    if (!order) {
      this.logger.warn(
        `Order ${orderId} no longer exists; skipping queued receipt`,
      );
      return;
    }

    const to = order.user?.email || row.recipientEmail;
    if (!to) return;

    const receipt = await this.buildOrderReceiptContext(order);
    await this.emailService.sendOrderReceiptEmail({ to, receipt });
  }

  private async buildOrderReceiptContext(
    order: Order,
  ): Promise<OrderReceiptContext> {
    const frontendUrl = (
      process.env.MALL_FRONTEND_URL ||
      process.env.FRONTEND_URL ||
      'http://localhost:3003'
    ).replace(/\/$/, '');

    const items = (order.items ?? []).map((item) => {
      const quantity = Number(item.quantity) || 0;
      const unitPrice = Number(item.price) || 0;
      const variantSummary = item.selectedVariants
        ? Object.entries(item.selectedVariants)
            .map(([key, value]) => `${key}: ${value}`)
            .join(', ')
        : null;
      return {
        title: item.product?.title || 'Item',
        quantity,
        unitPrice,
        lineTotal: Number((unitPrice * quantity).toFixed(2)),
        variantSummary,
      };
    });

    const serviceBookings = (order.productServiceBookings ?? []).map((link) => {
      const booking = link.serviceBooking;
      return {
        name: booking?.service?.name || 'Service booking',
        startTime: booking?.startTime ?? null,
        endTime: booking?.endTime ?? null,
        amount: Number(booking?.totalAmount ?? 0),
      };
    });

    const giftCards = await this.giftCardRepository.find({
      where: { purchaseOrderId: order.id },
      relations: ['template', 'purchaseBusiness'],
    });
    const giftCardPurchases = giftCards.map((card) => ({
      label:
        card.template?.name ||
        (card.purchaseBusiness?.businessName
          ? `${card.purchaseBusiness.businessName} gift card`
          : 'Gift card'),
      amount: Number(card.initialBalance),
    }));

    const subtotal = Number(
      (
        items.reduce((sum, item) => sum + item.lineTotal, 0) +
        serviceBookings.reduce((sum, booking) => sum + booking.amount, 0) +
        giftCardPurchases.reduce((sum, card) => sum + card.amount, 0)
      ).toFixed(2),
    );

    const discounts: Array<{ label: string; amount: number }> = [];
    if (Number(order.offerDiscountApplied) > 0) {
      discounts.push({
        label: order.appliedOffer?.name
          ? `Offer: ${order.appliedOffer.name}`
          : 'Offer discount',
        amount: Number(order.offerDiscountApplied),
      });
    }
    if (Number(order.couponDiscountApplied) > 0) {
      discounts.push({
        label: order.couponCode
          ? `Coupon (${order.couponCode})`
          : 'Coupon discount',
        amount: Number(order.couponDiscountApplied),
      });
    }
    if (Number(order.rewardDiscountApplied) > 0) {
      discounts.push({
        label: 'Rewards discount',
        amount: Number(order.rewardDiscountApplied),
      });
    }
    if (Number(order.priceReducerAmountApplied) > 0) {
      discounts.push({
        label: order.priceReducerCode
          ? `Voucher coupon (${order.priceReducerCode})`
          : 'Voucher coupon',
        amount: Number(order.priceReducerAmountApplied),
      });
    }
    if (Number(order.giftCardAmountApplied) > 0) {
      discounts.push({
        label: order.giftCardCode
          ? `Gift card applied (${maskInstrumentCode(order.giftCardCode)})`
          : 'Gift card applied',
        amount: Number(order.giftCardAmountApplied),
      });
    }
    if (Number(order.voucherAmountApplied) > 0) {
      discounts.push({
        label: order.voucherCode
          ? `Voucher applied (${maskInstrumentCode(order.voucherCode)})`
          : 'Voucher applied',
        amount: Number(order.voucherAmountApplied),
      });
    }
    if (Number(order.moneyVoucherAmountApplied) > 0) {
      discounts.push({
        label: order.moneyVoucherCode
          ? `Money voucher applied (${maskInstrumentCode(order.moneyVoucherCode)})`
          : 'Money voucher applied',
        amount: Number(order.moneyVoucherAmountApplied),
      });
    }

    const paymentMethodLabels: Record<string, string> = {
      [PaymentMethod.STRIPE]: 'Card (Stripe)',
      [PaymentMethod.PAYPAL]: 'PayPal',
      [PaymentMethod.MCOM_WALLET]: 'MCOM Wallet',
    };
    const rawMethod = String(order.payment?.paymentMethod ?? '');
    const paymentMethod =
      paymentMethodLabels[rawMethod] ||
      (rawMethod
        ? rawMethod.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        : 'Unknown');

    const currency = (
      order.payment?.currency || 'GBP'
    ).toUpperCase();
    const customerName =
      `${order.user?.firstName ?? ''} ${order.user?.lastName ?? ''}`.trim() ||
      order.user?.email ||
      undefined;
    const address = order.shippingAddress;

    return {
      customerName,
      customerEmail: order.user?.email,
      orderId: order.id,
      invoiceNumber: `INV-${order.id.replace(/-/g, '').slice(0, 10).toUpperCase()}`,
      orderDate: order.created_at,
      status: order.status || OrderStatus.COMPLETED,
      currency,
      items,
      serviceBookings,
      giftCardPurchases,
      subtotal,
      discounts,
      shippingFee: Number(order.estimatedShippingFee) || 0,
      totalPaid: Number(order.total) || 0,
      payment: {
        method: paymentMethod,
        status: order.payment?.status || 'paid',
        reference:
          order.payment?.providerRef || order.payment?.transactionId || null,
        mcomChargeId: order.payment?.mcomChargeId || null,
        amount: Number(order.payment?.amount ?? order.total) || 0,
        currency,
        date: order.payment?.created_at ?? order.created_at,
      },
      shippingAddress: address
        ? {
            recipientName: address.recipientName,
            addressLine1: address.addressLine1,
            addressLine2: address.addressLine2,
            city: address.city,
            state: address.state,
            postalCode: address.postalCode,
            country: address.country,
            phoneNumber: address.phoneNumber,
          }
        : null,
      viewOrderUrl: `${frontendUrl}/dashboard/store/orders`,
    };
  }

  private async dispatchGiftCardDelivery(row: EmailQueue): Promise<void> {
    const giftCardId = (row.payload as any)?.giftCardId;
    if (!giftCardId) return;

    const card = await this.giftCardRepository.findOne({
      where: { id: giftCardId },
      relations: ['purchaseBusiness', 'template', 'purchaser'],
    });
    if (!card) {
      this.logger.warn(
        `Gift card ${giftCardId} no longer exists; skipping queued delivery`,
      );
      return;
    }

    const recipientEmail = card.recipientEmail || row.recipientEmail;
    if (!recipientEmail) return;

    const purchaserName =
      `${card.purchaser?.firstName ?? ''} ${card.purchaser?.lastName ?? ''}`.trim() ||
      card.purchaser?.name ||
      undefined;
    const purchaserEmail = card.purchaser?.email?.trim().toLowerCase();
    const recipientEmailNormalized = recipientEmail.trim().toLowerCase();
    const isGiftCard = Boolean(
      purchaserEmail &&
        recipientEmailNormalized &&
        purchaserEmail !== recipientEmailNormalized,
    );

    await this.emailService.sendGiftCardEmail({
      to: recipientEmail,
      recipientName: card.recipientName,
      senderName:
        card.senderName ||
        (isGiftCard ? purchaserName : undefined) ||
        card.purchaseBusiness?.businessName,
      businessName: card.purchaseBusiness?.businessName,
      amount: Number(card.initialBalance),
      currency: card.currency,
      code: card.code,
      personalMessage: card.personalMessage,
      expiryDate: card.expiryDate,
      htmlBody: card.htmlBody,
    });

    if (
      card.deliveryStatus === GiftCardDeliveryStatus.PENDING ||
      !card.isActive
    ) {
      card.deliveryStatus = GiftCardDeliveryStatus.DELIVERED;
      card.isActive = true;
      await this.giftCardRepository.save(card);
    }
  }

  private async dispatchVoucherDelivery(row: EmailQueue): Promise<void> {
    const voucherId = (row.payload as any)?.voucherId;
    if (!voucherId) return;

    const voucher = await this.voucherRepository.findOne({
      where: { id: voucherId },
      relations: ['voucherProduct', 'business', 'buyer', 'recipient'],
    });
    if (!voucher) {
      this.logger.warn(
        `Voucher ${voucherId} no longer exists; skipping queued delivery`,
      );
      return;
    }

    const recipientEmail = voucher.recipientEmail || row.recipientEmail;
    if (!recipientEmail) return;

    const buyerName =
      `${voucher.buyer?.firstName ?? ''} ${voucher.buyer?.lastName ?? ''}`.trim() ||
      voucher.buyer?.email ||
      undefined;

    await this.emailService.sendVoucherEmail({
      to: recipientEmail,
      recipientName: voucher.recipientName,
      senderName: buyerName,
      businessName: voucher.business?.businessName,
      voucherName: voucher.voucherProduct?.name,
      amount: Number(voucher.initialValue),
      currency: 'GBP',
      code: voucher.code,
      personalMessage: voucher.personalMessage,
      expiryDate: voucher.expiresAt,
    });

    if (voucher.status === VoucherStatus.DISABLED) {
      voucher.status = VoucherStatus.UNREDEEMED;
      await this.voucherRepository.save(voucher);
    }
  }
}
