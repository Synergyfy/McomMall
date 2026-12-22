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
      default:
        throw new Error(`Unknown email queue type: ${row.type}`);
    }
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
