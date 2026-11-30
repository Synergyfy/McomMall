import { Global, Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { AccessPassPlan } from './entities/access-pass-plan.entity';
import { AccessPassCode } from './entities/access-pass-code.entity';
import { AccessPassGrant } from './entities/access-pass-grant.entity';
import { AccessPassGrantEvent } from './entities/access-pass-grant-event.entity';
import { AccessPassCheckout } from './entities/access-pass-checkout.entity';
import { AccessPassEmailOutbox } from './entities/access-pass-email-outbox.entity';
import { AccessPassSyncEvent } from './entities/access-pass-sync-event.entity';
import { AccessPassPlansService } from './services/access-pass-plans.service';
import { AccessPassGrantsService } from './services/access-pass-grants.service';
import { AccessPassEntitlementService } from './services/access-pass-entitlement.service';
import { AccessPassCodesService } from './services/access-pass-codes.service';
import { AccessPassEmailOutboxService } from './services/access-pass-email-outbox.service';
import { AccessPassExpiryService } from './services/access-pass-expiry.service';
import { AccessPassPurchaseService } from './services/access-pass-purchase.service';
import { AccessPassesController } from './controllers/access-passes.controller';
import { AccessPassAdminController } from './controllers/access-pass-admin.controller';
import { AccessPassCatalogueController } from './controllers/access-pass-catalogue.controller';
import { AccessPassPaymentListener } from './listeners/access-pass-payment.listener';
import { CentralAccessPassMapper } from './central/central-access-pass.mapper';
import { EmailModule } from '../email/email.module';
import { PaymentsModule } from '../payments/payments.module';
import { MembershipModule } from '../membership/membership.module';
import { SsoModule } from '../sso/sso.module';

/**
 * Access passes: a prepaid, fixed-duration, single-product entitlement that
 * sits below plans/memberships in the capability resolver.
 *
 * Implemented: catalogue CRUD, grant/stack/revoke ledger, code generation and
 * row-locked redemption, free and paid checkout via MCOM Pay, the webhook
 * backstop, the durable email outbox, the hourly expiry sweep, the
 * capability/subscription fallback and MCOM Central access-pass reconciliation.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      AccessPassPlan,
      AccessPassCode,
      AccessPassGrant,
      AccessPassGrantEvent,
      AccessPassCheckout,
      AccessPassEmailOutbox,
      AccessPassSyncEvent,
      User,
    ]),
    EmailModule,
    PaymentsModule,
    MembershipModule,
    forwardRef(() => SsoModule),
  ],
  controllers: [
    AccessPassesController,
    AccessPassAdminController,
    AccessPassCatalogueController,
  ],
  providers: [
    AccessPassPlansService,
    AccessPassGrantsService,
    AccessPassEntitlementService,
    AccessPassCodesService,
    AccessPassEmailOutboxService,
    AccessPassExpiryService,
    AccessPassPurchaseService,
    AccessPassPaymentListener,
    CentralAccessPassMapper,
  ],
  exports: [
    AccessPassPlansService,
    AccessPassGrantsService,
    AccessPassEntitlementService,
    AccessPassCodesService,
    AccessPassEmailOutboxService,
    AccessPassPurchaseService,
    CentralAccessPassMapper,
  ],
})
export class AccessPassModule {}
