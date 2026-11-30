import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { MCOM_PAY_PURCHASE_PAID } from '../../payments/payments.events';
import { AccessPassPurchaseService } from '../services/access-pass-purchase.service';

/**
 * Finishes an access-pass purchase when the MCOM Pay webhook fires. The
 * browser confirm endpoint is the happy path; this listener is the backstop if
 * the buyer closes the tab after paying.
 */
@Injectable()
export class AccessPassPaymentListener {
  private readonly logger = new Logger(AccessPassPaymentListener.name);

  constructor(
    private readonly purchaseService: AccessPassPurchaseService,
  ) {}

  @OnEvent(MCOM_PAY_PURCHASE_PAID)
  async handle(payload: {
    purpose?: string;
    context?: Record<string, any>;
    chargeId: string;
    method: string;
    providerRef?: string | null;
  }) {
    if (payload?.purpose !== 'ACCESS_PASS') return;
    try {
      await this.purchaseService.fulfilFromWebhook(payload);
      this.logger.log(
        `Completed access-pass purchase from webhook (${payload.chargeId}).`,
      );
    } catch (err: any) {
      this.logger.error(
        `Access-pass webhook completion failed for ${payload.chargeId}: ${
          err?.message || err
        }`,
      );
      // Rethrow so the webhook returns 5xx and Central retries the delivery.
      throw err;
    }
  }
}
