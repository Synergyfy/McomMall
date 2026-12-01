import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, LessThanOrEqual, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AccessPassGrant } from '../entities/access-pass-grant.entity';
import { AccessPassGrantEvent } from '../entities/access-pass-grant-event.entity';
import { AccessPassCode } from '../entities/access-pass-code.entity';
import { AccessPassCheckout } from '../entities/access-pass-checkout.entity';
import {
  AccessPassCheckoutStatus,
  AccessPassCodeStatus,
  AccessPassGrantEventType,
  AccessPassGrantStatus,
} from '../enums/access-pass.enums';
import { AccessPassGrantsService } from './access-pass-grants.service';
import { CAPABILITY_ENTITLEMENT_CHANGED } from '../../../common/capability/capability.events';

const BATCH_SIZE = 500;

/**
 * Cleanup sweep. Read paths already test `expires_at > now()`, so this job is
 * not the source of truth; it keeps statuses and admin reporting accurate.
 */
@Injectable()
export class AccessPassExpiryService {
  private readonly logger = new Logger(AccessPassExpiryService.name);

  constructor(
    @InjectRepository(AccessPassGrant)
    private readonly grants: Repository<AccessPassGrant>,
    @InjectRepository(AccessPassGrantEvent)
    private readonly grantEvents: Repository<AccessPassGrantEvent>,
    @InjectRepository(AccessPassCode)
    private readonly codes: Repository<AccessPassCode>,
    @InjectRepository(AccessPassCheckout)
    private readonly checkouts: Repository<AccessPassCheckout>,
    private readonly grantsService: AccessPassGrantsService,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async handleCron(): Promise<void> {
    try {
      const result = await this.sweep();
      if (result.grants || result.codes || result.checkouts) {
        this.logger.log(
          `Access-pass sweep: ${result.grants} grant(s), ${result.codes} code(s), ${result.checkouts} checkout(s) expired`,
        );
      }
    } catch (err: any) {
      this.logger.error(
        `Access-pass expiry sweep failed: ${err?.message || err}`,
      );
    }
  }

  async sweep(now = new Date()) {
    const expiredGrants = await this.grants.find({
      where: {
        status: AccessPassGrantStatus.ACTIVE,
        expiresAt: LessThanOrEqual(now),
      },
      take: BATCH_SIZE,
    });

    for (const grant of expiredGrants) {
      grant.status = AccessPassGrantStatus.EXPIRED;
      await this.grants.save(grant);
      await this.grantEvents.save(
        this.grantEvents.create({
          grantId: grant.id,
          eventType: AccessPassGrantEventType.EXPIRED,
          source: grant.source,
          transactionId: grant.transactionId,
          expiresAtBefore: grant.expiresAt,
          expiresAtAfter: grant.expiresAt,
        }),
      );
      await this.grantsService.clearAccessCaches(grant.userId);
      this.eventEmitter?.emit(CAPABILITY_ENTITLEMENT_CHANGED, {
        userId: grant.userId,
        reason: 'access_pass_expired',
      });
    }

    const codesResult = await this.codes.update(
      {
        status: AccessPassCodeStatus.ACTIVE,
        expiresAt: LessThanOrEqual(now),
      },
      { status: AccessPassCodeStatus.EXPIRED },
    );

    const staleBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const checkoutsResult = await this.checkouts.update(
      {
        status: AccessPassCheckoutStatus.PENDING,
        created_at: LessThan(staleBefore),
      },
      { status: AccessPassCheckoutStatus.EXPIRED },
    );

    return {
      grants: expiredGrants.length,
      codes: codesResult.affected ?? 0,
      checkouts: checkoutsResult.affected ?? 0,
    };
  }
}
