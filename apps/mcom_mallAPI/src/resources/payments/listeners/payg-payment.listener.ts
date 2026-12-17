import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { MCOM_PAY_PURCHASE_PAID } from '../payments.events';
import { PaymentsService } from '../services/payments.service';

@Injectable()
export class PaygPaymentListener {
  private readonly logger = new Logger(PaygPaymentListener.name);

  constructor(private readonly paymentsService: PaymentsService) {}

  @OnEvent(MCOM_PAY_PURCHASE_PAID)
  async handle(payload: {
    purpose?: string;
    context?: Record<string, any>;
    chargeId: string;
    method: string;
    providerRef?: string | null;
  }) {
    if (payload?.purpose !== 'PAYG_TOPUP') return;
    try {
      await this.paymentsService.completePaygFromWebhook({
        context: payload.context ?? {},
        method: payload.method,
        chargeId: payload.chargeId,
        providerRef: payload.providerRef,
      });
      this.logger.log(`Completed PAYG payment from webhook (${payload.chargeId}).`);
    } catch (err: any) {
      this.logger.error(
        `PAYG webhook completion failed for ${payload.chargeId}: ${
          err?.message || err
        }`,
      );
      throw err;
    }
  }
}
