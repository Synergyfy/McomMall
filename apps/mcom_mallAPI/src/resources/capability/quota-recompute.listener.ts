import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import {
  CAPABILITY_ENTITLEMENT_CHANGED,
  CAPABILITY_PLAN_VARIANT_CHANGED,
  CapabilityEntitlementChangedEvent,
  CapabilityPlanVariantChangedEvent,
} from '../../common/capability/capability.events';
import { CapabilityService } from './capability.service';

@Injectable()
export class QuotaRecomputeListener {
  private readonly logger = new Logger(QuotaRecomputeListener.name);

  constructor(
    private readonly capabilityService: CapabilityService,
    private readonly dataSource: DataSource,
  ) {}

  @OnEvent(CAPABILITY_ENTITLEMENT_CHANGED)
  async handle(payload: CapabilityEntitlementChangedEvent) {
    if (!payload?.userId) return;
    await this.recomputeUser(payload.userId);
  }

  @OnEvent(CAPABILITY_PLAN_VARIANT_CHANGED)
  async handleVariantChanged(payload: CapabilityPlanVariantChangedEvent) {
    if (!payload?.variantId) return;
    try {
      const rows: Array<{ userId: string }> = await this.dataSource.query(
        `SELECT DISTINCT "userId"
           FROM "memberships"
          WHERE "planVariantId" = $1
            AND "isActive" = true
         UNION
         SELECT DISTINCT "user_id" AS "userId"
           FROM "mcom_central_membership_grants"
          WHERE "plan_variant_id" = $1
            AND "isActive" = true`,
        [payload.variantId],
      );
      for (const row of rows) {
        await this.recomputeUser(row.userId);
      }
    } catch (error: any) {
      this.logger.error(
        `Failed to recompute quota locks for variant ${payload.variantId}: ${
          error?.message || error
        }`,
      );
    }
  }

  private async recomputeUser(userId: string) {
    try {
      await this.capabilityService.recomputeQuotaLocks(userId);
    } catch (error: any) {
      this.logger.error(
        `Failed to recompute quota locks for ${userId}: ${
          error?.message || error
        }`,
      );
    }
  }
}
