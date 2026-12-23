import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { User } from '../users/entities/user.entity';
import { EmailQueueService } from '../email/email-queue.service';
import {
  maskEmail,
  maskInstrumentCode,
} from '../../common/utils/instrument-code.util';
import {
  CheckoutInstrumentType,
  InstrumentCheckoutAuthorization,
} from './entities/instrument-checkout-authorization.entity';

export interface CodeRevealInput {
  instrumentType: 'gift_card' | 'voucher';
  instrumentId: string;
  code: string;
  balance: number | string | null | undefined;
  instrumentLabel?: string;
}

export interface CodeRevealResult {
  code?: string;
  maskedCode: string;
  revealed: boolean;
  requiresOtp: boolean;
  emailHint?: string;
  expiresInSeconds?: number;
  message?: string;
}

export interface CheckoutOtpRequestInput {
  instrumentType: CheckoutInstrumentType;
  instrumentId: string;
  requester: Pick<User, 'id' | 'email'> & {
    firstName?: string | null;
    lastName?: string | null;
  };
  ownerId?: string | null;
  ownerEmail: string;
  ownerName?: string;
  instrumentLabel?: string;
}

export interface CheckoutOtpChallenge {
  requiresOtp: true;
  emailHint: string;
  expiresInSeconds: number;
  message: string;
}

export interface CheckoutOtpVerifyInput {
  instrumentType: CheckoutInstrumentType;
  instrumentId: string;
  requesterId: string;
  otp: string;
}

export interface MarkCheckoutUsedInput {
  instrumentType: CheckoutInstrumentType;
  instrumentId: string;
  requesterId: string;
  orderId: string;
  amount?: number;
}

/**
 * Enforces server-side masking of gift card / voucher codes and issues a
 * short-lived email OTP when the user needs to reveal a code with a balance.
 *
 * Successful verification is remembered on the user for a configurable
 * window so we don't ask for an OTP on every single reveal click.
 */
@Injectable()
export class InstrumentCodeAccessService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(InstrumentCheckoutAuthorization)
    private readonly checkoutAuthorizationRepository: Repository<InstrumentCheckoutAuthorization>,
    private readonly emailQueueService: EmailQueueService,
    private readonly configService: ConfigService,
  ) {}

  private verificationTtlMinutes(): number {
    const raw = this.configService.get<string>(
      'INSTRUMENT_CODE_REVEAL_TTL_MINUTES',
    );
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 15;
  }

  private otpTtlMinutes(): number {
    const raw = this.configService.get<string>('INSTRUMENT_CODE_OTP_TTL_MINUTES');
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
  }

  private otpSecret(): string {
    return (
      this.configService.get<string>('COOKIE_SECRET') ||
      process.env.COOKIE_SECRET ||
      'mcom-mall-instrument-code-otp'
    );
  }

  private checkoutOtpTtlMinutes(): number {
    const raw = this.configService.get<string>(
      'INSTRUMENT_CHECKOUT_OTP_TTL_MINUTES',
    );
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
  }

  private checkoutVerificationTtlMinutes(): number {
    const raw = this.configService.get<string>(
      'INSTRUMENT_CHECKOUT_VERIFICATION_TTL_MINUTES',
    );
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
  }

  private hashOtp(userId: string, otp: string): string {
    return createHmac('sha256', this.otpSecret())
      .update(`${userId}:${otp.trim()}`)
      .digest('hex');
  }

  private hashCheckoutOtp(
    requesterId: string,
    instrumentType: CheckoutInstrumentType,
    instrumentId: string,
    otp: string,
  ): string {
    return createHmac('sha256', this.otpSecret())
      .update(
        `checkout:${instrumentType}:${instrumentId}:${requesterId}:${otp.trim()}`,
      )
      .digest('hex');
  }

  private otpMatches(expectedHash: string, actualHash: string): boolean {
    const expectedBuffer = Buffer.from(expectedHash, 'hex');
    const actualBuffer = Buffer.from(actualHash, 'hex');
    return (
      expectedBuffer.length === actualBuffer.length &&
      timingSafeEqual(expectedBuffer, actualBuffer)
    );
  }

  private hasBalance(balance: CodeRevealInput['balance']): boolean {
    const numeric = Number(balance);
    return Number.isFinite(numeric) && numeric > 0;
  }

  private async loadUser(userId: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    return user;
  }

  async revealForUser(
    user: Pick<User, 'id'>,
    input: CodeRevealInput,
  ): Promise<CodeRevealResult> {
    const maskedCode = maskInstrumentCode(input.code);

    // Zero-balance instruments no longer carry spendable value, so there is
    // nothing sensitive left to protect.
    if (!this.hasBalance(input.balance)) {
      return {
        code: input.code,
        maskedCode,
        revealed: true,
        requiresOtp: false,
      };
    }

    const loaded = await this.loadUser(user.id);
    const verifiedAt = loaded.instrumentCodeVerifiedAt
      ? new Date(loaded.instrumentCodeVerifiedAt).getTime()
      : 0;
    const ttlMs = this.verificationTtlMinutes() * 60_000;
    if (verifiedAt && Date.now() - verifiedAt < ttlMs) {
      return {
        code: input.code,
        maskedCode,
        revealed: true,
        requiresOtp: false,
      };
    }

    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const otpTtl = this.otpTtlMinutes();
    const now = new Date();

    loaded.instrumentCodeOtpHash = this.hashOtp(loaded.id, otp);
    loaded.instrumentCodeOtpExpiresAt = new Date(
      now.getTime() + otpTtl * 60_000,
    );
    loaded.instrumentCodeOtpSentAt = now;
    loaded.instrumentCodeOtpAttempts = 0;
    await this.userRepository.save(loaded);

    const label =
      input.instrumentLabel ||
      (input.instrumentType === 'gift_card' ? 'gift card' : 'voucher');
    await this.emailQueueService.enqueueCodeRevealOtp({
      to: loaded.email,
      name: loaded.firstName,
      otp,
      expiresInMinutes: otpTtl,
      instrumentLabel: label,
    });

    return {
      maskedCode,
      revealed: false,
      requiresOtp: true,
      emailHint: maskEmail(loaded.email),
      expiresInSeconds: otpTtl * 60,
      message: `We sent a 6-digit verification code to ${maskEmail(loaded.email)}.`,
    };
  }

  async verifyOtpForUser(
    user: Pick<User, 'id'>,
    input: CodeRevealInput & { otp: string },
  ): Promise<CodeRevealResult> {
    const maskedCode = maskInstrumentCode(input.code);

    if (!this.hasBalance(input.balance)) {
      return {
        code: input.code,
        maskedCode,
        revealed: true,
        requiresOtp: false,
      };
    }

    const loaded = await this.loadUser(user.id);
    const otp = String(input.otp ?? '').trim();
    if (!/^\d{6}$/.test(otp)) {
      throw new BadRequestException('Enter the 6-digit verification code.');
    }
    if (
      !loaded.instrumentCodeOtpHash ||
      !loaded.instrumentCodeOtpExpiresAt
    ) {
      throw new BadRequestException(
        'No verification code is pending. Please request a new code.',
      );
    }
    if (new Date(loaded.instrumentCodeOtpExpiresAt).getTime() < Date.now()) {
      loaded.instrumentCodeOtpHash = null;
      loaded.instrumentCodeOtpExpiresAt = null;
      loaded.instrumentCodeOtpAttempts = 0;
      await this.userRepository.save(loaded);
      throw new BadRequestException(
        'Verification code has expired. Please request a new code.',
      );
    }
    if ((loaded.instrumentCodeOtpAttempts ?? 0) >= 5) {
      throw new BadRequestException(
        'Too many incorrect attempts. Please request a new code.',
      );
    }

    const expected = this.hashOtp(loaded.id, otp);
    const expectedBuffer = Buffer.from(expected, 'hex');
    const actualBuffer = Buffer.from(loaded.instrumentCodeOtpHash, 'hex');
    const matches =
      expectedBuffer.length === actualBuffer.length &&
      timingSafeEqual(expectedBuffer, actualBuffer);

    if (!matches) {
      loaded.instrumentCodeOtpAttempts =
        (loaded.instrumentCodeOtpAttempts ?? 0) + 1;
      await this.userRepository.save(loaded);
      throw new BadRequestException('Invalid verification code.');
    }

    loaded.instrumentCodeOtpHash = null;
    loaded.instrumentCodeOtpExpiresAt = null;
    loaded.instrumentCodeOtpAttempts = 0;
    loaded.instrumentCodeVerifiedAt = new Date();
    await this.userRepository.save(loaded);

    return {
      code: input.code,
      maskedCode,
      revealed: true,
      requiresOtp: false,
    };
  }

  /* ---------------------------------------------------------------------- */
  /* Checkout ownership guard                                               */
  /* ---------------------------------------------------------------------- */

  /**
   * Send a one-time code to the owner of a gift card / voucher so they can
   * authorise another signed-in shopper to check its balance and use it.
   */
  async requestCheckoutOtp(
    input: CheckoutOtpRequestInput,
  ): Promise<CheckoutOtpChallenge> {
    const ownerEmail = String(input.ownerEmail ?? '')
      .trim()
      .toLowerCase();
    if (!ownerEmail) {
      throw new BadRequestException(
        `No owner email is registered for this ${
          input.instrumentType === 'gift_card' ? 'gift card' : 'voucher'
        }.`,
      );
    }

    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const otpTtl = this.checkoutOtpTtlMinutes();
    const now = new Date();

    let record = await this.checkoutAuthorizationRepository.findOne({
      where: {
        instrumentType: input.instrumentType,
        instrumentId: input.instrumentId,
        requesterId: input.requester.id,
      },
    });
    if (!record) {
      record = this.checkoutAuthorizationRepository.create({
        instrumentType: input.instrumentType,
        instrumentId: input.instrumentId,
        requesterId: input.requester.id,
      });
    }
    record.ownerId = input.ownerId ?? null;
    record.ownerEmail = ownerEmail;
    record.otpHash = this.hashCheckoutOtp(
      input.requester.id,
      input.instrumentType,
      input.instrumentId,
      otp,
    );
    record.otpExpiresAt = new Date(now.getTime() + otpTtl * 60_000);
    record.otpAttempts = 0;
    record.verifiedAt = null;
    record.verificationExpiresAt = null;
    await this.checkoutAuthorizationRepository.save(record);

    const label =
      input.instrumentLabel ||
      (input.instrumentType === 'gift_card' ? 'gift card' : 'voucher');
    const requesterName =
      `${input.requester.firstName ?? ''} ${input.requester.lastName ?? ''}`.trim() ||
      input.requester.email;

    await this.emailQueueService.enqueueInstrumentUseOtp({
      to: ownerEmail,
      name: input.ownerName,
      otp,
      expiresInMinutes: otpTtl,
      instrumentLabel: label,
      requesterName,
      requesterEmail: input.requester.email,
    });

    return {
      requiresOtp: true,
      emailHint: maskEmail(ownerEmail),
      expiresInSeconds: otpTtl * 60,
      message: `We sent a 6-digit verification code to the owner of this ${label} (${maskEmail(
        ownerEmail,
      )}). Enter it to continue.`,
    };
  }

  async verifyCheckoutOtp(input: CheckoutOtpVerifyInput): Promise<void> {
    const record = await this.checkoutAuthorizationRepository.findOne({
      where: {
        instrumentType: input.instrumentType,
        instrumentId: input.instrumentId,
        requesterId: input.requesterId,
      },
    });
    if (
      !record ||
      !record.otpHash ||
      !record.otpExpiresAt
    ) {
      throw new BadRequestException(
        'No verification code is pending. Please request a new code.',
      );
    }

    const otp = String(input.otp ?? '').trim();
    if (!/^\d{6}$/.test(otp)) {
      throw new BadRequestException('Enter the 6-digit verification code.');
    }
    if (new Date(record.otpExpiresAt).getTime() < Date.now()) {
      record.otpHash = null;
      record.otpExpiresAt = null;
      record.otpAttempts = 0;
      await this.checkoutAuthorizationRepository.save(record);
      throw new BadRequestException(
        'Verification code has expired. Please request a new code.',
      );
    }
    if ((record.otpAttempts ?? 0) >= 5) {
      throw new BadRequestException(
        'Too many incorrect attempts. Please request a new code.',
      );
    }

    const expected = this.hashCheckoutOtp(
      input.requesterId,
      input.instrumentType,
      input.instrumentId,
      otp,
    );
    if (!this.otpMatches(expected, record.otpHash)) {
      record.otpAttempts = (record.otpAttempts ?? 0) + 1;
      await this.checkoutAuthorizationRepository.save(record);
      throw new BadRequestException('Invalid verification code.');
    }

    const now = new Date();
    record.otpHash = null;
    record.otpExpiresAt = null;
    record.otpAttempts = 0;
    record.verifiedAt = now;
    record.verificationExpiresAt = new Date(
      now.getTime() + this.checkoutVerificationTtlMinutes() * 60_000,
    );
    await this.checkoutAuthorizationRepository.save(record);
  }

  /** True when the signed-in shopper has a still-valid owner OTP approval. */
  async hasValidCheckoutVerification(
    instrumentType: CheckoutInstrumentType,
    instrumentId: string,
    requesterId?: string | null,
  ): Promise<boolean> {
    if (!requesterId) return false;
    try {
      const record = await this.checkoutAuthorizationRepository.findOne({
        where: { instrumentType, instrumentId, requesterId },
      });
      if (!record?.verifiedAt || !record.verificationExpiresAt) return false;
      return new Date(record.verificationExpiresAt).getTime() > Date.now();
    } catch {
      return false;
    }
  }

  /**
   * Record that a shopper actually used the instrument on a successful
   * checkout. No-op for owners, who never create an OTP authorisation row.
   */
  async markCheckoutUsed(
    input: MarkCheckoutUsedInput,
    manager?: EntityManager,
  ): Promise<void> {
    const repo =
      manager && typeof manager.getRepository === 'function'
        ? manager.getRepository(InstrumentCheckoutAuthorization)
        : this.checkoutAuthorizationRepository;
    if (!repo) return;
    const record = await repo.findOne({
      where: {
        instrumentType: input.instrumentType,
        instrumentId: input.instrumentId,
        requesterId: input.requesterId,
      },
    });
    if (!record) return;
    record.usedAt = new Date();
    record.orderId = input.orderId;
    record.usedAmount =
      input.amount !== undefined && Number.isFinite(Number(input.amount))
        ? Number(input.amount)
        : record.usedAmount ?? null;
    await repo.save(record);
  }
}
