import { Injectable, Logger } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { User } from '../users/entities/user.entity';

type MailOptions = Parameters<MailerService['sendMail']>[0];

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  constructor(private readonly mailerService: MailerService) {}

  /**
   * Emails are a best-effort side effect: a mail failure must never fail the
   * business operation (partnership request, booking, …) that triggered it.
   */
  private async send(options: MailOptions, description: string) {
    try {
      return await this.mailerService.sendMail(options);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to send ${description}: ${message}`);
      return null;
    }
  }

  async sendUserWelcomeEmail(user: User) {
    await this.send(
      {
        to: user.email,
        subject: 'Welcome to McomMall!',
        template: './welcome',
        context: {
          name: user.firstName,
        },
      },
      `welcome email to ${user.email}`,
    );
  }

  async sendPartnershipRequestEmail(
    receiver: User,
    sender: User,
    itemDetails?: { baseItemName: string; plusItemName: string },
  ) {
    const frontendUrl = (
      process.env.MALL_FRONTEND_URL ||
      process.env.FRONTEND_URL ||
      'http://localhost:3003'
    ).replace(/\/$/, '');
    const actionUrl = `${frontendUrl}/dashboard/marketing/my-partners`;
    const senderInitials =
      (sender.firstName?.[0] || 'U') + (sender.lastName?.[0] || '');

    await this.send(
      {
        to: receiver.email,
        subject: itemDetails
          ? `Proposal: Connect ${itemDetails.baseItemName} + ${itemDetails.plusItemName}`
          : `New Partnership Request from ${sender.firstName}`,
        template: './partnership-request',
        context: {
          receiverName: receiver.firstName,
          senderName: `${sender.firstName} ${sender.lastName}`,
          senderEmail: sender.email,
          senderInitials: senderInitials.toUpperCase(),
          isItemRequest: !!itemDetails,
          baseItemName: itemDetails?.baseItemName,
          plusItemName: itemDetails?.plusItemName,
          actionUrl,
          year: new Date().getFullYear(),
        },
      },
      `partnership request email to ${receiver.email}`,
    );
  }

  /**
   * Invite a friend to share a purchased gift card or voucher. Best effort:
   * the share row is the source of truth, the email is only a notification.
   */
  async sendInstrumentShareInvite(context: {
    to: string;
    inviterName?: string;
    instrumentType: 'gift card' | 'voucher';
    instrumentName?: string;
    businessName?: string;
    acceptUrl: string;
  }) {
    const inviter = context.inviterName?.trim() || 'A friend';
    const label = context.instrumentType;
    const business = context.businessName ? ` from ${context.businessName}` : '';
    const name = context.instrumentName ? ` "${context.instrumentName}"` : '';
    await this.send(
      {
        to: context.to,
        subject: `${inviter} invited you to share a ${label}`,
        html: `
          <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1c140d">
            <h2>You've been invited to share a ${label}</h2>
            <p><strong>${inviter}</strong> invited you to share their ${label}${name}${business}.</p>
            <p>For your protection you must accept the invitation before you can spend from it.</p>
            <p>
              <a href="${context.acceptUrl}" style="display:inline-block;background:#ea580c;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">
                Review &amp; accept invitation
              </a>
            </p>
            <p style="font-size:12px;color:#888">If you weren't expecting this, you can safely ignore this email.</p>
          </div>
        `,
      },
      `${label} share invite email to ${context.to}`,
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

    await this.send(
      {
        to: receiver.email,
        subject,
        template: './booking-notification',
        context: {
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
        },
      },
      `booking notification to ${receiver.email}`,
    );
  }

  /**
   * Access-pass delivery is retried by a durable outbox, so these methods
   * deliberately rethrow: the worker must see a failure to schedule a retry.
   * The outbox worker is the only caller.
   */
  async sendAccessPassCode(context: {
    recipientEmail: string;
    code: string;
    planName: string;
    durationDays: number;
    expiresAt?: string | Date | null;
    redemptionUrl?: string;
    recipientName?: string;
  }) {
    try {
      return await this.mailerService.sendMail({
        to: context.recipientEmail,
        subject: `Your ${context.planName} access pass`,
        template: './access-pass-code',
        context: {
          ...context,
          year: new Date().getFullYear(),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Failed to send access-pass code to ${context.recipientEmail}: ${message}`,
      );
      throw error;
    }
  }

  async sendAccessPassRevoked(context: {
    recipientEmail: string;
    planName: string;
    reason: string;
    revokedAt?: string | Date | null;
    recipientName?: string;
    supportUrl?: string;
  }) {
    try {
      return await this.mailerService.sendMail({
        to: context.recipientEmail,
        subject: `Your ${context.planName} access pass was revoked`,
        template: './access-pass-revoked',
        context: {
          ...context,
          year: new Date().getFullYear(),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Failed to send access-pass revocation to ${context.recipientEmail}: ${message}`,
      );
      throw error;
    }
  }
}
