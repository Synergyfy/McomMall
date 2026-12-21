import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VoucherConsumerController } from './voucher-consumer.controller';
import { VoucherBusinessController } from './voucher-business.controller';
import { VoucherAdminController } from './voucher-admin.controller';
import { Voucher } from './entities/voucher.entity';
import { VoucherProduct } from './entities/voucher-product.entity';
import { VoucherTransaction } from './entities/voucher-transaction.entity';
import { VoucherShare } from './entities/voucher-share.entity';
import { EmailModule } from '../email/email.module';
import { Business } from '../listings/entities/listing.entity';
import { User } from '../users/entities/user.entity';
import { Order } from '../order/entities/order.entity';
import { OrderPayment } from '../order/entities/order-payment.entity';
import { VoucherService } from './voucher.service';
import { VoucherPaymentListener } from './voucher-payment.listener';
import { WalletModule } from '../wallet/wallet.module';
import { PaymentsModule } from '../payments/payments.module';
import { DigitalValueModule } from '../digital-value/digital-value.module';
import { PartnerInstrumentsModule } from '../partner-instruments/partner-instruments.module';
import { CapabilityModule } from '../capability/capability.module';
import { InstrumentCodeAccessModule } from '../instrument-code-access/instrument-code-access.module';

@Module({
  imports: [
    DigitalValueModule,
    PartnerInstrumentsModule,
    TypeOrmModule.forFeature([
      Voucher,
      VoucherProduct,
      VoucherTransaction,
      VoucherShare,
      Business,
      User,
      Order,
      OrderPayment,
    ]),
    EmailModule,
    InstrumentCodeAccessModule,
    forwardRef(() => WalletModule),
    PaymentsModule,
    forwardRef(() => CapabilityModule),
  ],
  controllers: [
    VoucherConsumerController,
    VoucherBusinessController,
    VoucherAdminController,
  ],
  providers: [VoucherService, VoucherPaymentListener],
  exports: [VoucherService],
})
export class VoucherModule {}
