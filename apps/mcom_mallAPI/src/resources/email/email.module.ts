import { Logger, Module } from '@nestjs/common';
import { MailerModule } from '@nestjs-modules/mailer';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailService } from './email.service';
import { EmailQueueService } from './email-queue.service';
import { EmailQueue } from './entities/email-queue.entity';
import { GiftCard } from '../gift-card/entities/gift-card.entity';
import { Voucher } from '../voucher/entities/voucher.entity';
import { Order } from '../order/entities/order.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([EmailQueue, GiftCard, Voucher, Order]),
    MailerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        const user = configService.get<string>('EMAIL_USER');
        const pass = configService.get<string>('EMAIL_PASSWORD');
        const from =
          configService.get<string>('SMTP_FROM') ||
          configService.get<string>('EMAIL_FROM') ||
          (user ? `"McomMall" <${user}>` : '"No Reply" <noreply@example.com>');

        // Without credentials nodemailer fails every send with
        // `Missing credentials for "PLAIN"`. Fall back to the JSON transport so
        // local/dev environments log emails instead of breaking the request that
        // triggered them. When Resend is configured EmailService bypasses this
        // transport entirely.
        const resendKey = configService.get<string>('RESEND_API_KEY');
        if (!user || !pass) {
          if (!resendKey) {
            new Logger('EmailModule').warn(
              'EMAIL_USER / EMAIL_PASSWORD and RESEND_API_KEY are not configured — emails will be logged instead of sent.',
            );
          }
          return {
            transport: { jsonTransport: true },
            defaults: { from },
          };
        }

        return {
          transport: {
            host: configService.get<string>('EMAIL_HOST') || 'smtp.gmail.com',
            port: Number(configService.get<string>('EMAIL_PORT')) || 465,
            secure: configService.get<string>('EMAIL_SECURE') !== 'false',
            auth: { user, pass },
          },
          defaults: { from },
        };
      },
      inject: [ConfigService],
    }),
  ],
  controllers: [],
  providers: [EmailService, EmailQueueService],
  exports: [EmailService, EmailQueueService],
})
export class EmailModule {}
