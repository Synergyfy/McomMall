import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccessPassEmailOutbox } from '../entities/access-pass-email-outbox.entity';
import { AccessPassCode } from '../entities/access-pass-code.entity';
import { AccessPassGrant } from '../entities/access-pass-grant.entity';
import {
  AccessPassEmailStatus,
  AccessPassEmailType,
} from '../enums/access-pass.enums';
import { EmailService } from '../../email/email.service';

/** A `processing` row older than this is assumed abandoned and may be retried. */
const PROCESSING_STALE_MS = 2 * 60_000;
const MAX_BACKOFF_MINUTES = 60;

interface CodeDeliveryPayload {
  codeId: string;
  code: string;
  planName: string;
  durationDays: number;
  expiresAt: string | null;
  recipientEmail: string;
  recipientName?: string;
  redemptionUrl: string;
}

interface RevocationPayload {
  grantId: string;
  planName: string;
  reason: string;
  revokedAt: string | null;
  recipientEmail: string;
  recipientName?: string;
  supportUrl: string;
}

function isUniqueViolation(err: any): boolean {
  return err?.code === '23505' || err?.driverError?.code === '23505';
}

/**
 * Durable access-pass email. Business transactions only write a row; this
 * worker performs the SMTP call and retries with exponential backoff.
 */
@Injectable()
export class AccessPassEmailOutboxService {
  private readonly logger = new Logger(AccessPassEmailOutboxService.name);

  constructor(
    @InjectRepository(AccessPassEmailOutbox)
    private readonly outbox: Repository<AccessPassEmailOutbox>,
    @InjectRepository(AccessPassCode)
    private readonly codes: Repository<AccessPassCode>,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
  ) {}

  async enqueueCodeDelivery(input: {
    code: Pick<AccessPassCode, 'id' | 'code' | 'expiresAt'>;
    planName: string;
    durationDays: number;
    recipientEmail: string;
    recipientName?: string;
    force?: boolean;
  }): Promise<AccessPassEmailOutbox | null> {
    const recipientEmail = input.recipientEmail?.trim().toLowerCase();
    if (!recipientEmail) return null;

    const frontendUrl = this.frontendUrl();
    const payload: CodeDeliveryPayload = {
      codeId: input.code.id,
      code: input.code.code,
      planName: input.planName,
      durationDays: input.durationDays,
      expiresAt: input.code.expiresAt
        ? new Date(input.code.expiresAt).toISOString()
        : null,
      recipientEmail,
      recipientName: input.recipientName,
      redemptionUrl: `${frontendUrl}/dashboard/access-passes/redeem?code=${encodeURIComponent(
        input.code.code,
      )}`,
    };

    return this.enqueue({
      type: AccessPassEmailType.CODE_DELIVERY,
      recipientEmail,
      dedupeKey: input.force
        ? `code:${input.code.id}:${recipientEmail}:resend:${Date.now()}`
        : `code:${input.code.id}:${recipientEmail}`,
      payload: payload as unknown as Record<string, unknown>,
    });
  }

  async enqueueRevocation(input: {
    grant: AccessPassGrant;
    recipientEmail: string;
    recipientName?: string;
    reason: string;
    force?: boolean;
  }): Promise<AccessPassEmailOutbox | null> {
    const recipientEmail = input.recipientEmail?.trim().toLowerCase();
    if (!recipientEmail) return null;

    const payload: RevocationPayload = {
      grantId: input.grant.id,
      planName: input.grant.planName,
      reason: input.reason,
      revokedAt: input.grant.revokedAt
        ? new Date(input.grant.revokedAt).toISOString()
        : new Date().toISOString(),
      recipientEmail,
      recipientName: input.recipientName,
      supportUrl: `${this.frontendUrl()}/dashboard/support-tickets`,
    };

    return this.enqueue({
      type: AccessPassEmailType.REVOCATION_NOTICE,
      recipientEmail,
      dedupeKey: input.force
        ? `grant:${input.grant.id}:revoked:${recipientEmail}:resend:${Date.now()}`
        : `grant:${input.grant.id}:revoked:${recipientEmail}`,
      payload: payload as unknown as Record<string, unknown>,
    });
  }

  private async enqueue(input: {
    type: AccessPassEmailType;
    recipientEmail: string;
    dedupeKey: string;
    payload: Record<string, unknown>;
  }): Promise<AccessPassEmailOutbox | null> {
    try {
      const row = this.outbox.create({
        ...input,
        status: AccessPassEmailStatus.PENDING,
        attempts: 0,
        maxAttempts: 5,
        nextAttemptAt: new Date(),
        lastError: null,
        sentAt: null,
      });
      return await this.outbox.save(row);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      // The automatic event was already queued. Resends deliberately use a
      // timestamped key so they always create a new row.
      return this.outbox.findOne({
        where: { dedupeKey: input.dedupeKey },
      });
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron(): Promise<void> {
    try {
      const processed = await this.processPending();
      if (processed > 0) {
        this.logger.log(`Processed ${processed} access-pass email row(s)`);
      }
    } catch (err: any) {
      this.logger.error(
        `Access-pass email worker failed: ${err?.message || err}`,
      );
    }
  }

  async processPending(limit = 25): Promise<number> {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - PROCESSING_STALE_MS);

    const rows = await this.outbox
      .createQueryBuilder('outbox')
      .where(
        '(outbox.status = :pending AND outbox.nextAttemptAt <= :now) OR (outbox.status = :processing AND outbox.updated_at < :staleBefore)',
        {
          pending: AccessPassEmailStatus.PENDING,
          processing: AccessPassEmailStatus.PROCESSING,
          now,
          staleBefore,
        },
      )
      .orderBy('outbox.created_at', 'ASC')
      .take(limit)
      .getMany();

    let processed = 0;
    for (const row of rows) {
      const claim = await this.outbox
        .createQueryBuilder()
        .update(AccessPassEmailOutbox)
        .set({ status: AccessPassEmailStatus.PROCESSING })
        .where('id = :id', { id: row.id })
        .andWhere('status = :status', { status: row.status })
        .execute();

      if (!claim.affected) continue;

      try {
        await this.dispatch(row);
        await this.outbox.update(row.id, {
          status: AccessPassEmailStatus.SENT,
          sentAt: new Date(),
          lastError: null,
        });

        if (row.type === AccessPassEmailType.CODE_DELIVERY) {
          const payload = row.payload as unknown as CodeDeliveryPayload;
          if (payload?.codeId) {
            await this.codes.update(payload.codeId, {
              emailSentAt: new Date(),
            });
          }
        }
        processed += 1;
      } catch (err: any) {
        const attempts = row.attempts + 1;
        const failed = attempts >= row.maxAttempts;
        const backoffMinutes = Math.min(
          MAX_BACKOFF_MINUTES,
          Math.pow(2, attempts),
        );
        await this.outbox.update(row.id, {
          status: failed
            ? AccessPassEmailStatus.FAILED
            : AccessPassEmailStatus.PENDING,
          attempts,
          lastError: String(err?.message || err).slice(0, 2000),
          nextAttemptAt: failed
            ? row.nextAttemptAt
            : new Date(Date.now() + backoffMinutes * 60_000),
        });
        this.logger.warn(
          `Access-pass email ${row.id} attempt ${attempts} failed: ${err?.message || err}`,
        );
      }
    }

    return processed;
  }

  private async dispatch(row: AccessPassEmailOutbox): Promise<void> {
    if (row.type === AccessPassEmailType.CODE_DELIVERY) {
      const payload = row.payload as unknown as CodeDeliveryPayload;
      await this.emailService.sendAccessPassCode({
        recipientEmail: payload.recipientEmail,
        code: payload.code,
        planName: payload.planName,
        durationDays: payload.durationDays,
        expiresAt: payload.expiresAt,
        redemptionUrl: payload.redemptionUrl,
        recipientName: payload.recipientName,
      });
      return;
    }

    if (row.type === AccessPassEmailType.REVOCATION_NOTICE) {
      const payload = row.payload as unknown as RevocationPayload;
      await this.emailService.sendAccessPassRevoked({
        recipientEmail: payload.recipientEmail,
        planName: payload.planName,
        reason: payload.reason,
        revokedAt: payload.revokedAt,
        recipientName: payload.recipientName,
        supportUrl: payload.supportUrl,
      });
      return;
    }

    throw new Error(`Unknown access-pass email type: ${row.type}`);
  }

  private frontendUrl(): string {
    return (
      this.configService.get<string>('MALL_FRONTEND_URL') ||
      this.configService.get<string>('FRONTEND_URL') ||
      'http://localhost:3003'
    ).replace(/\/$/, '');
  }
}
