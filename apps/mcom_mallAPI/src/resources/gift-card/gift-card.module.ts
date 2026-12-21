import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GiftCardConsumerController } from './gift-card-consumer.controller';
import { GiftCardMerchantController } from './gift-card-merchant.controller';
import { GiftCardAdminController } from './gift-card-admin.controller';
import { GiftCardAssetController } from './gift-card-asset.controller';
import { AssetCategoryController } from './asset-category.controller';
import { GiftCard } from './entities/gift-card.entity';
import { GiftCardTemplate } from './entities/gift-card-template.entity';
import { GiftCardTransaction } from './entities/gift-card-transaction.entity';
import { GiftCardSettings } from './entities/gift-card-settings.entity';
import { Business } from '../listings/entities/listing.entity';
import { Order } from '../order/entities/order.entity';
import { OrderPayment } from '../order/entities/order-payment.entity';
import { GiftCardAsset } from './entities/gift-card-asset.entity';
import { AssetCategory } from './entities/asset-category.entity';
import { GiftCardTheme } from './entities/gift-card-theme.entity';
import { GiftCardShare } from './entities/gift-card-share.entity';
import { EmailModule } from '../email/email.module';
import { WalletModule } from '../wallet/wallet.module';
import { PaymentsModule } from '../payments/payments.module';
import { GiftCardService } from './gift-card.service';
import { GiftCardPaymentListener } from './gift-card-payment.listener';
import { GiftCardAssetService } from './gift-card-asset.service';
import { AssetCategoryService } from './asset-category.service';
import { User } from '../users/entities/user.entity';
import { CapabilityModule } from '../capability/capability.module';
import { DigitalValueModule } from '../digital-value/digital-value.module';
import { PartnerInstrumentsModule } from '../partner-instruments/partner-instruments.module';
import { VoucherModule } from '../voucher/voucher.module';
import { InstrumentCodeAccessModule } from '../instrument-code-access/instrument-code-access.module';

@Module({
  imports: [
    DigitalValueModule,
    PartnerInstrumentsModule,
    forwardRef(() => CapabilityModule),
    TypeOrmModule.forFeature([
      GiftCard,
      GiftCardTemplate,
      GiftCardTransaction,
      GiftCardSettings,
      Business,
      Order,
      OrderPayment,
      GiftCardAsset,
      AssetCategory,
      GiftCardTheme,
      GiftCardShare,
      User,
    ]),
    EmailModule,
    InstrumentCodeAccessModule,
    forwardRef(() => WalletModule),
    PaymentsModule,
    forwardRef(() => VoucherModule),
  ],
  controllers: [
    GiftCardConsumerController,
    GiftCardMerchantController,
    GiftCardAdminController,
    GiftCardAssetController,
    AssetCategoryController,
  ],
  providers: [
    GiftCardService,
    GiftCardAssetService,
    AssetCategoryService,
    GiftCardPaymentListener,
  ],
  exports: [GiftCardService, GiftCardAssetService, AssetCategoryService],
})
export class GiftCardModule {}
