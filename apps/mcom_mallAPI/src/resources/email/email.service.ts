import { Injectable, Logger, Optional } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';
import { User } from '../users/entities/user.entity';
import {
  accessPassCodeEmailHtml,
  accessPassRevokedEmailHtml,
  bookingNotificationEmailHtml,
  codeRevealOtpHtml,
  giftCardEmailHtml,
  instrumentShareInviteHtml,
  instrumentUseOtpHtml,
  orderReceiptEmailHtml,
  OrderReceiptContext,
  partnershipRequestEmailHtml,
  voucherEmailHtml,
  welcomeEmailHtml,
} from './email-templates';

type MailOptions = Parameters<MailerService['sendMail']>[0];

interface HtmlMailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly mailerService: MailerService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private env(key: string): string | undefined {
    const value =
      this.configService?.get<string>(key) ?? process.env[key] ?? undefined;
    return value?.trim() ? value.trim() : undefined;
  }

  private frontendUrl(): string {
    return (
      this.env('MALL_FRONTEND_URL') ||
      this.env('FRONTEND_URL') ||
      'http://localhost:3003'
    ).replace(/\/$/, '');
  }

  private fromAddress(): string {
    return (
      this.env('SMTP_FROM') ||
      this.env('EMAIL_FROM') ||
      'Central Hub Solution <no-reply@centralhubsolution.com>'
    );
  }

  private async sendViaResend(
    apiKey: string,
    options: HtmlMailOptions,
  ): Promise<{ id?: string }> {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.fromAddress(),
        to: [options.to],
        subject: options.subject,
        html: options.html,
        ...(options.text ? { text: options.text } : {}),
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(
        `Resend API responded with ${response.status}: ${body.slice(0, 500)}`,
      );
    }

    return (await response.json().catch(() => ({}))) as { id?: string };
  }

  /**
   * Central delivery method. Uses Resend when RESEND_API_KEY is configured,
   * otherwise falls back to the configured Nodemailer transport (which in
   * local/dev logs the email via jsonTransport).
   *
   * `throwOnError` is used by queue workers so failures are retried.
   */
  private async deliver(
    options: HtmlMailOptions,
    description: string,
    throwOnError = false,
  ) {
    try {
      const apiKey = this.env('RESEND_API_KEY');
      if (apiKey) {
        return await this.sendViaResend(apiKey, options);
      }
      return await this.mailerService.sendMail(options as MailOptions);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to send ${description}: ${message}`);
      if (throwOnError) throw error;
      return null;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Account / marketplace notifications                                    */
  /* ---------------------------------------------------------------------- */

  async sendUserWelcomeEmail(user: User) {
    await this.deliver(
      {
        to: user.email,
        subject: 'Welcome to McomMall!',
        html: welcomeEmailHtml({ name: user.firstName }),
      },
      `welcome email to ${user.email}`,
    );
  }

  async sendPartnershipRequestEmail(
    receiver: User,
    sender: User,
    itemDetails?: { baseItemName: string; plusItemName: string },
  ) {
    const frontendUrl = this.frontendUrl();
    const actionUrl = `${frontendUrl}/dashboard/marketing/my-partners`;
    const senderInitials =
      (sender.firstName?.[0] || 'U') + (sender.lastName?.[0] || '');

    await this.deliver(
      {
        to: receiver.email,
        subject: itemDetails
          ? `Proposal: Connect ${itemDetails.baseItemName} + ${itemDetails.plusItemName}`
          : `New Partnership Request from ${sender.firstName}`,
        html: partnershipRequestEmailHtml({
          receiverName: receiver.firstName,
          senderName: `${sender.firstName} ${sender.lastName}`,
          senderEmail: sender.email,
          senderInitials: senderInitials.toUpperCase(),
          isItemRequest: !!itemDetails,
          baseItemName: itemDetails?.baseItemName,
          plusItemName: itemDetails?.plusItemName,
          actionUrl,
          year: new Date().getFullYear(),
        }),
      },
      `partnership request email to ${receiver.email}`,
    );
  }

  async sendBookingNotification(booking: any, isOwner: boolean) {
    const receiver = isOwner ? booking.service.business.user : booking.user;
    const subject = isOwner
      ? `New Booking Request: ${booking.service.name}`
      : `Booking Confirmation: ${booking.service.name}`;

    const startTime = new Date(booking.startTime);
    const dateFormatted = startTime.toLocaleDateString('en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const timeFormatted = startTime.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const isPaid = !!booking.payment || !!booking.paymentIntentId;

    await this.deliver(
      {
        to: receiver.email,
        subject,
        html: bookingNotificationEmailHtml({
          receiverName: receiver.firstName,
          isOwner,
          serviceName: booking.service.name,
          bookingId: booking.id.slice(0, 8).toUpperCase(),
          date: dateFormatted,
          time: timeFormatted,
          address: booking.address,
          phone: booking.phone,
          guests: booking.numberOfGuests,
          staff: booking.numberOfStaff,
          totalAmount: (booking.totalAmount || 0).toFixed(2),
          isPaid,
          status: booking.status,
          problemDescription: booking.problemDescription,
          year: new Date().getFullYear(),
        }),
      },
      `booking notification to ${receiver.email}`,
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Gift cards / vouchers / sharing                                        */
  /* ---------------------------------------------------------------------- */

  async sendGiftCardEmail(context: {
    to: string;
    recipientName?: string;
    senderName?: string;
    businessName?: string;
    amount: number;
    currency?: string;
    code: string;
    personalMessage?: string;
    expiryDate?: string | Date | null;
    htmlBody?: string | null;
  }) {
    const viewUrl = `${this.frontendUrl()}/dashboard/history/gift-card`;
    const sender = context.senderName || context.businessName || 'MCOM Mall';
    return this.deliver(
      {
        to: context.to,
        subject: `You've received a gift card from ${sender}!`,
        html: giftCardEmailHtml({
          recipientName: context.recipientName,
          senderName: context.senderName,
          businessName: context.businessName,
          amount: context.amount,
          currency: context.currency,
          code: context.code,
          personalMessage: context.personalMessage,
          expiryDate: context.expiryDate,
          viewUrl,
          customHtml: context.htmlBody,
        }),
      },
      `gift card email to ${context.to}`,
      true,
    );
  }

  async sendVoucherEmail(context: {
    to: string;
    recipientName?: string;
    senderName?: string;
    businessName?: string;
    voucherName?: string;
    amount: number;
    currency?: string;
    code: string;
    personalMessage?: string;
    expiryDate?: string | Date | null;
  }) {
    const viewUrl = `${this.frontendUrl()}/dashboard/history/my-vouchers`;
    const sender = context.senderName || context.businessName || 'MCOM Mall';
    return this.deliver(
      {
        to: context.to,
        subject: `You've received a voucher from ${sender}!`,
        html: voucherEmailHtml({
          recipientName: context.recipientName,
          senderName: context.senderName,
          businessName: context.businessName,
          voucherName: context.voucherName,
          amount: context.amount,
          currency: context.currency,
          code: context.code,
          personalMessage: context.personalMessage,
          expiryDate: context.expiryDate,
          viewUrl,
        }),
      },
      `voucher email to ${context.to}`,
      true,
    );
  }

  /**
   * Invite a friend to share a purchased gift card or voucher. Contains clear
   * step-by-step instructions so the recipient knows exactly how to accept and
   * spend from the instrument.
   */
  async sendInstrumentShareInvite(context: {
    to: string;
    inviterName?: string;
    inviterEmail?: string;
    instrumentType: 'gift card' | 'voucher';
    instrumentName?: string;
    businessName?: string;
    acceptUrl: string;
  }) {
    const inviter = context.inviterName?.trim() || 'A friend';
    const label = context.instrumentType;
    return this.deliver(
      {
        to: context.to,
        subject: `${inviter} invited you to share a ${label}`,
        html: instrumentShareInviteHtml({
          inviterName: context.inviterName,
          inviterEmail: context.inviterEmail,
          instrumentType: context.instrumentType,
          instrumentName: context.instrumentName,
          businessName: context.businessName,
          acceptUrl: context.acceptUrl,
        }),
      },
      `${label} share invite email to ${context.to}`,
      true,
    );
  }

  async sendCodeRevealOtp(context: {
    to: string;
    name?: string;
    otp: string;
    expiresInMinutes: number;
    instrumentLabel?: string;
  }) {
    return this.deliver(
      {
        to: context.to,
        subject: `Your MCOM Mall verification code: ${context.otp}`,
        html: codeRevealOtpHtml({
          name: context.name,
          otp: context.otp,
          expiresInMinutes: context.expiresInMinutes,
          instrumentLabel: context.instrumentLabel,
        }),
      },
      `code reveal OTP email to ${context.to}`,
      true,
    );
  }

  async sendInstrumentUseOtp(context: {
    to: string;
    name?: string;
    otp: string;
    expiresInMinutes: number;
    instrumentLabel?: string;
    requesterName?: string;
    requesterEmail?: string;
  }) {
    return this.deliver(
      {
        to: context.to,
        subject: `Authorise this checkout: ${context.otp}`,
        html: instrumentUseOtpHtml({
          name: context.name,
          otp: context.otp,
          expiresInMinutes: context.expiresInMinutes,
          instrumentLabel: context.instrumentLabel,
          requesterName: context.requesterName,
          requesterEmail: context.requesterEmail,
        }),
      },
      `instrument use OTP email to ${context.to}`,
      true,
    );
  }

  async sendOrderReceiptEmail(context: {
    to: string;
    receipt: OrderReceiptContext;
  }) {
    return this.deliver(
      {
        to: context.to,
        subject: `Your MCOM Mall invoice & receipt (${context.receipt.invoiceNumber})`,
        html: orderReceiptEmailHtml(context.receipt),
      },
      `order receipt email to ${context.to}`,
      true,
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Access passes (durable outbox retries rely on these throwing)          */
  /* ---------------------------------------------------------------------- */

  async sendAccessPassCode(context: {
    recipientEmail: string;
    code: string;
    planName: string;
    durationDays: number;
    expiresAt?: string | Date | null;
    redemptionUrl?: string;
    recipientName?: string;
  }) {
    return this.deliver(
      {
        to: context.recipientEmail,
        subject: `Your ${context.planName} access pass`,
        html: accessPassCodeEmailHtml({
          ...context,
          year: new Date().getFullYear(),
        }),
      },
      `access-pass code to ${context.recipientEmail}`,
      true,
    );
  }

  async sendAccessPassRevoked(context: {
    recipientEmail: string;
    planName: string;
    reason: string;
    revokedAt?: string | Date | null;
    recipientName?: string;
    supportUrl?: string;
  }) {
    return this.deliver(
      {
        to: context.recipientEmail,
        subject: `Your ${context.planName} access pass was revoked`,
        html: accessPassRevokedEmailHtml({
          ...context,
          year: new Date().getFullYear(),
        }),
      },
      `access-pass revocation to ${context.recipientEmail}`,
      true,
    );
  }
}
