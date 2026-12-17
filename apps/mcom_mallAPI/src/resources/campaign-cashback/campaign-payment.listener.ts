import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { MCOM_PAY_PURCHASE_PAID } from '../payments/payments.events';
import { CampaignCashbackService } from './campaign-cashback.service';

@Injectable()
export class CampaignPaymentListener {
  private readonly logger = new Logger(CampaignPaymentListener.name);

  constructor(private readonly campaignService: CampaignCashbackService) {}

  @OnEvent(MCOM_PAY_PURCHASE_PAID)
  async handle(payload: {
    purpose?: string;
    context?: Record<string, any>;
    chargeId: string;
    method: string;
    providerRef?: string | null;
  }) {
    if (payload?.purpose !== 'CAMPAIGN') return;
    try {
      await this.campaignService.completeContributionFromWebhook({
        context: payload.context ?? {},
        method: payload.method,
        chargeId: payload.chargeId,
        providerRef: payload.providerRef,
      });
      this.logger.log(
        `Completed campaign contribution from webhook (${payload.chargeId}).`,
      );
    } catch (err: any) {
      this.logger.error(
        `Campaign contribution webhook completion failed for ${payload.chargeId}: ${
          err?.message || err
        }`,
      );
      throw err;
    }
  }
}
