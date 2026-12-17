import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MembershipModule } from '../membership/membership.module';
import { PlanVariant } from '../plans/entities/plan-variant.entity';
import { TakedealsAction } from './entities/takedeals-action.entity';
import { TakedealsClick } from './entities/takedeals-click.entity';
import { TakedealsClickReport } from './entities/takedeals-click-report.entity';
import { TakedealsCoupon } from './entities/takedeals-coupon.entity';
import { TakedealsMerchant } from './entities/takedeals-merchant.entity';
import { TakedealsOffer } from './entities/takedeals-offer.entity';
import { TakedealsSyncRun } from './entities/takedeals-sync-run.entity';
import { TakedealsAdminController } from './takedeals-admin.controller';
import { TakedealsAdminService } from './takedeals-admin.service';
import { TakedealsClient } from './takedeals.client';
import { TakedealsPublicController } from './takedeals-public.controller';
import { TakedealsPublicService } from './takedeals-public.service';
import { TakedealsSyncService } from './takedeals-sync.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TakedealsMerchant,
      TakedealsCoupon,
      TakedealsOffer,
      TakedealsClick,
      TakedealsSyncRun,
      TakedealsClickReport,
      TakedealsAction,
      PlanVariant,
    ]),
    MembershipModule,
  ],
  controllers: [TakedealsAdminController, TakedealsPublicController],
  providers: [
    TakedealsClient,
    TakedealsSyncService,
    TakedealsAdminService,
    TakedealsPublicService,
  ],
  exports: [
    TakedealsClient,
    TakedealsSyncService,
    TakedealsAdminService,
    TakedealsPublicService,
  ],
})
export class TakedealsModule {}
