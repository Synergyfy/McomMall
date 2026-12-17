import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { APP_INTERCEPTOR, APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UsersModule } from './resources/users/users.module';
import dataSource from './database/data-source';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { LoggingMiddleware } from './middleware/logging.middleware';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();
import commissionConfig from './config/commission.config';
import { envValidationSchema } from './config/env.validation';
import { FeatureFlagsModule } from './common/feature-flags/feature-flags.module';
import { AuthModule } from './resources/auth/auth.module';
import { ListingsModule } from './resources/listings/listings.module';
import { ClaimModule } from './resources/claim/claim.module';
import { ProductModule } from './resources/product/product.module';
import { CampaignModule } from './resources/campaign/campaign.module';
import { PaymentsModule } from './resources/payments/payments.module';
import { CouponModule } from './resources/coupon/coupon.module';
import { OrderModule } from './resources/order/order.module';
import { CartModule } from './resources/cart/cart.module';
import { MessagingModule } from './resources/messaging/messaging.module';
import { WishlistModule } from './resources/wishlist/wishlist.module';
import { BookingModule } from './resources/booking/booking.module';
import { ServicesModule } from './resources/services/services.module';
import { OfferModule } from './resources/offer/offer.module';
import { NotificationModule } from './resources/notification/notification.module';
import { ReviewsModule } from './resources/reviews/reviews.module';
import { ActivitiesModule } from './resources/activities/activities.module';
import { WalletModule } from './resources/wallet/wallet.module';
import { StatsModule } from './resources/stats/stats.module';
import { GiftCardModule } from './resources/gift-card/gift-card.module';
import { AdminModule } from './resources/admin/admin.module';
import { VoucherModule } from './resources/voucher/voucher.module';
import { ExchangeModule } from './resources/exchange/exchange.module';
import { PartnershipModule } from './resources/partnership/partnership.module';
import { ServiceProviderProfileModule } from './resources/service-provider-profile/service-provider-profile.module';
import { MembershipModule } from './resources/membership/membership.module';
import { SearchModule } from './resources/search/search.module';
import { DisputeModule } from './resources/dispute/dispute.module';
import { PlansModule } from './resources/plans/plans.module';
import { AccessPassModule } from './resources/access-passes/access-passes.module';
import { TaxonomyModule } from './resources/taxonomy/taxonomy.module';
import { MoneyEngineModule } from './resources/money-engine/money-engine.module';
import { MarketplaceModule } from './resources/marketplace/marketplace.module';
import { ProvisionModule } from './resources/provision/provision.module';
import { ShippingAddressModule } from './resources/shipping-address/shipping-address.module';
import { HelpRequestsModule } from './help-requests/help-requests.module';
import { TerminalCashbackModule } from './resources/terminal-cashback/terminal-cashback.module';
import { CampaignCashbackModule } from './resources/campaign-cashback/campaign-cashback.module';
import { SubscriptionGuard } from './common/guards/subscription.guard';
import { SupportTicketsModule } from './resources/support-tickets/support-tickets.module';
import { SeasonsModule } from './resources/seasons/seasons.module';
import { DigitalValueModule } from './resources/digital-value/digital-value.module';
import { ShippingModule } from './resources/shipping/shipping.module';
import { LocalMallModule } from './resources/localmall/localmall.module';
import { GoogleBusinessModule } from './resources/google-business/google-business.module';
import { EventsModule } from './resources/events/events.module';
import { InterestSignalsModule } from './resources/interest-signals/interest-signals.module';
import { VisibilityModule } from './resources/visibility/visibility.module';
import { SsoModule } from './resources/sso/sso.module';
import { ProfileSyncModule } from './resources/profile-sync/profile-sync.module';
import { MembershipSyncModule } from './resources/membership-sync/membership-sync.module';
import { MediaProxyModule } from './resources/media-proxy/media-proxy.module';
import { ServiceMeshModule } from './resources/service-mesh/service-mesh.module';
import { RewardsIntegrationModule } from './resources/rewards-integration/rewards-integration.module';
import { PartnerInstrumentsModule } from './resources/partner-instruments/partner-instruments.module';
import { DiscoverModule } from './resources/discover/discover.module';
import { CustomerDirectoryModule } from './resources/customer-directory/customer-directory.module';
import { LoyaltyModule } from './resources/loyalty/loyalty.module';
import { SettingsModule } from './resources/settings/settings.module';
import { FlashSalesModule } from './resources/flash-sales/flash-sales.module';
import { QuizModule } from './resources/quiz/quiz.module';
import { CustomerModule } from './resources/customer/customer.module';
import { BoroughsModule } from './resources/boroughs/boroughs.module';
import { HighStreetsModule } from './resources/high-streets/high-streets.module';
import { ServiceTemplatesModule } from './resources/service-templates/service-templates.module';
import { AdminRolesModule } from './resources/admin-roles/admin-roles.module';
import { VerificationsModule } from './resources/verifications/verifications.module';
import { TrainingModulesModule } from './resources/training/training.module';
import { OnboardingModule } from './resources/onboarding/onboarding.module';
import { QualityModule } from './resources/quality/quality.module';
import { ExposModule } from './resources/expos/expos.module';
import { WebhooksModule } from './resources/webhooks/webhooks.module';
import { DealsModule } from './resources/deals/deals.module';
import { InstrumentsModule } from './resources/instruments/instruments.module';
import { PromotionalOfferModule } from './resources/promotional-offer/promotional-offer.module';
import { PromotionOfferModule } from './resources/promotion-offer/promotion-offer.module';
import { PromotionalCampaignModule } from './resources/promotional-campaign/promotional-campaign.module';
import { TakeadsModule } from './resources/takeads/takeads.module';
import { TakedealsModule } from './resources/takedeals/takedeals.module';
import { DashboardAccessModule } from './resources/dashboard-access/dashboard-access.module';
import { DashboardAccessGuard } from './resources/dashboard-access/guards/dashboard-access.guard';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    DashboardAccessModule,
    FlashSalesModule,
    QuizModule,
    CustomerModule,
    BoroughsModule,
    HighStreetsModule,
    ServiceTemplatesModule,
    AdminRolesModule,
    VerificationsModule,
    TrainingModulesModule,
    OnboardingModule,
    QualityModule,
    ExposModule,
    WebhooksModule,
    DealsModule,
    InstrumentsModule,
    PromotionalOfferModule,
    PromotionOfferModule,
    PromotionalCampaignModule,
    TakeadsModule,
    TakedealsModule,
    // Single global EventEmitter instance. Modules (order, shipping, …) inject
    // EventEmitter2 from this root registration instead of calling forRoot().
    EventEmitterModule.forRoot(),
    InterestSignalsModule,
    CustomerDirectoryModule,
    LoyaltyModule,
    SettingsModule,
    VisibilityModule,
    EventsModule,
    GoogleBusinessModule,
    LocalMallModule,
    DigitalValueModule,
    SupportTicketsModule,
    MarketplaceModule,
    MoneyEngineModule,
    TaxonomyModule,
    PlansModule,
    DisputeModule,
    SearchModule,
    MembershipModule,
    AccessPassModule,
    ServiceProviderProfileModule,
    PartnershipModule,
    AdminModule,
    ProvisionModule,
    ShippingAddressModule,
    ShippingModule,
    HelpRequestsModule,
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        path.resolve(__dirname, '../../.env'),
        path.resolve(process.cwd(), 'apps/mcom_mallAPI/.env'),
        '.env',
      ],
      load: [commissionConfig],
      validationSchema: envValidationSchema,
      validationOptions: {
        allowUnknown: true,
        abortEarly: false,
      },
    }),
    FeatureFlagsModule,
    TypeOrmModule.forRootAsync({
      useFactory: async () => ({
        ...dataSource.options,
        autoLoadEntities: true,
      }),
      dataSourceFactory: async () => dataSource,
    }),

    UsersModule,
    AuthModule,
    ListingsModule,
    ClaimModule,
    ProductModule,
    CampaignModule,
    PaymentsModule,
    CouponModule,
    OrderModule,
    CartModule,
    MessagingModule,
    WishlistModule,
    BookingModule,
    ServicesModule,
    OfferModule,
    NotificationModule,
    ReviewsModule,
    ActivitiesModule,
    WalletModule,
    StatsModule,
    GiftCardModule,
    VoucherModule,
    ExchangeModule,
    TerminalCashbackModule,
    CampaignCashbackModule,
    SeasonsModule,
    SsoModule,
    ProfileSyncModule,
    MembershipSyncModule,
    MediaProxyModule,
    ServiceMeshModule,
    PartnerInstrumentsModule,
    RewardsIntegrationModule,
    DiscoverModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    // Order matters: authenticate first, then enforce entitlement and dynamic
    // dashboard navigation access against the populated request.user.
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: SubscriptionGuard,
    },
    {
      provide: APP_GUARD,
      useClass: DashboardAccessGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
