import { Module, forwardRef } from '@nestjs/common';
import { MembershipService } from './membership.service';
import { MembershipPaymentListener } from './membership-payment.listener';
import { MembershipController } from './membership.controller';
import { MembershipAdminController } from './membership-admin.controller';
import { MembershipAdminService } from './membership-admin.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Membership } from './entities/membership.entity';
import { CentralMembershipGrant } from './entities/central-membership-grant.entity';
import { User } from '../users/entities/user.entity';
import { PaymentsModule } from '../payments/payments.module';
import { MembershipPayment } from './entities/membership-payment.entity';
import { SsoModule } from '../sso/sso.module';
import { MembershipCredit } from './entities/membership-credit.entity';
import { MembershipRenewal } from './entities/membership-renewal.entity';
import { MembershipRenewalService } from './services/membership-renewal.service';
import { PlansModule } from '../plans/plans.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Membership,
      CentralMembershipGrant,
      User,
      MembershipPayment,
      MembershipCredit,
      MembershipRenewal,
    ]),
    forwardRef(() => PaymentsModule),
    forwardRef(() => SsoModule),
    PlansModule,
  ],
  controllers: [MembershipController, MembershipAdminController],
  providers: [
    MembershipService,
    MembershipAdminService,
    MembershipRenewalService,
    MembershipPaymentListener,
  ],
  exports: [MembershipService, MembershipRenewalService],
})
export class MembershipModule {}
