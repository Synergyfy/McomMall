import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { ResolveTakedealsLinkDto } from './dto/takedeals-offer.dto';
import { TakedealsClient } from './takedeals.client';
import {
  applyCommissionModel,
  mapAction,
  mapCoupon,
  mapMerchant,
  isSafeHttpUrl,
  RawRecord,
} from './takedeals.mapper';
import { TakedealsAction } from './entities/takedeals-action.entity';
import { TakedealsClickReport } from './entities/takedeals-click-report.entity';
import { TakedealsCoupon } from './entities/takedeals-coupon.entity';
import { TakedealsMerchant } from './entities/takedeals-merchant.entity';
import { TakedealsOffer } from './entities/takedeals-offer.entity';
import {
  TakedealsSyncRun,
  TakedealsSyncRunType,
} from './entities/takedeals-sync-run.entity';
import {
  TAKEDEALS_SUBID_MAX_LENGTH,
  TAKEDEALS_SUBID_PREFIX,
} from './takedeals.constants';

export interface SyncResult {
  type: TakedealsSyncRunType;
  received: number;
  created: number;
  updated: number;
  failed: number;
}

@Injectable()
export class TakedealsSyncService {
  private readonly logger = new Logger(TakedealsSyncService.name);

  constructor(
    private readonly client: TakedealsClient,
    @InjectRepository(TakedealsMerchant)
    private readonly merchantRepository: Repository<TakedealsMerchant>,
    @InjectRepository(TakedealsCoupon)
    private readonly couponRepository: Repository<TakedealsCoupon>,
    @InjectRepository(TakedealsOffer)
    private readonly offerRepository: Repository<TakedealsOffer>,
    @InjectRepository(TakedealsClickReport)
    private readonly clickReportRepository: Repository<TakedealsClickReport>,
    @InjectRepository(TakedealsAction)
    private readonly actionRepository: Repository<TakedealsAction>,
    @InjectRepository(TakedealsSyncRun)
    private readonly syncRunRepository: Repository<TakedealsSyncRun>,
  ) {}

  get enabled(): boolean {
    return process.env.TAKEDEALS_SYNC_ENABLED !== 'false';
  }

  /**
   * TakeDeals carries a global catalogue (90k+ merchants). MCOM only wants the
   * markets it sells in, so the first sync is scoped by country.
   */
  get countries(): string {
    return process.env.TAKEDEALS_COUNTRIES || 'GB';
  }

  async syncAll(): Promise<SyncResult[]> {
    const results: SyncResult[] = [];
    results.push(await this.syncMerchants());
    results.push(await this.syncCoupons());
    results.push(await this.syncReports());
    return results;
  }

  async syncMerchants(): Promise<SyncResult> {
    return this.run('merchants', async () => {
      const sourceId = this.requireSourceId();
      const rows = await this.client.fetchAllMerchants({
        limit: 500,
        source_id: sourceId,
        country: this.countries,
        status: 'active',
      });
      let created = 0;
      let updated = 0;
      let failed = 0;

      for (const raw of rows) {
        const mapped = mapMerchant(raw);
        if (!mapped) {
          failed += 1;
          continue;
        }

        const existing = await this.merchantRepository.findOne({
          where: { externalMerchantId: mapped.externalMerchantId },
        });

        if (existing) {
          Object.assign(existing, mapped);
          await this.merchantRepository.save(existing);
          updated += 1;
        } else {
          await this.merchantRepository.save(
            this.merchantRepository.create(mapped),
          );
          created += 1;
        }
      }

      return { received: rows.length, created, updated, failed };
    });
  }

  async syncCoupons(): Promise<SyncResult> {
    return this.run('coupons', async () => {
      const sourceId = this.requireSourceId();
      const rows = await this.client.fetchAllCoupons({
        limit: 500,
        is_active: true,
        source_id: sourceId,
        geos: this.countries,
      });
      const merchants = await this.merchantRepository.find();
      const merchantIdByExternal = new Map(
        merchants.map((merchant) => [merchant.externalMerchantId, merchant.id]),
      );

      let created = 0;
      let updated = 0;
      let failed = 0;

      for (const raw of rows) {
        const mapped = mapCoupon(raw);
        if (!mapped) {
          failed += 1;
          continue;
        }

        const payload = {
          ...mapped,
          merchantId: mapped.externalMerchantId
            ? (merchantIdByExternal.get(mapped.externalMerchantId) ?? null)
            : null,
        };

        const existing = await this.couponRepository.findOne({
          where: { externalCouponId: mapped.externalCouponId },
        });

        if (existing) {
          Object.assign(existing, payload);
          await this.couponRepository.save(existing);
          updated += 1;
        } else {
          await this.couponRepository.save(
            this.couponRepository.create(payload),
          );
          created += 1;
        }
      }

      return { received: rows.length, created, updated, failed };
    });
  }

  /**
   * Pull the last `days` of action records. Rows are upserted so status
   * corrections and late updates replace earlier values.
   */
  async syncReports(days = 7): Promise<SyncResult> {
    return this.run('reports', async () => {
      const now = new Date();
      const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

      const actionRows = await this.client.fetchAllActions({
        action_date_from: this.formatDate(from),
        action_date_to: this.formatDate(now),
        limit: 100,
      });

      let created = 0;
      let updated = 0;
      let failed = 0;

      for (const raw of actionRows) {
        const mapped = mapAction(raw);
        if (!mapped) {
          failed += 1;
          continue;
        }
        const existing = await this.actionRepository.findOne({
          where: { actionId: mapped.actionId },
        });
        if (existing) {
          Object.assign(existing, mapped);
          await this.actionRepository.save(existing);
          updated += 1;
        } else {
          await this.actionRepository.save(
            this.actionRepository.create(mapped),
          );
          created += 1;
        }
      }

      return {
        received: actionRows.length,
        created,
        updated,
        failed,
      };
    });
  }

  /**
   * Resolve an offer's destination URL into a TakeDeals tracking link and
   * store it. An ineligible response must never be published.
   */
  async resolveOfferLink(offerId: string): Promise<TakedealsOffer> {
    const offer = await this.offerRepository.findOne({
      where: { id: offerId },
    });
    if (!offer) {
      throw new NotFoundException('TakeDeals offer not found');
    }

    if (!offer.subId) {
      offer.subId = await this.generateSubId();
    }

    // Coupon offers can already carry the tracking link supplied by TakeDeals.
    if (isSafeHttpUrl(offer.resolvedTrackingUrl)) {
      return offer;
    }

    const response = await this.client.resolveLink({
      targetUrl: offer.destinationUrl,
      subId: offer.subId,
    });

    const trackingLink = this.extractTrackingLink(response);
    if (!trackingLink) {
      throw new BadRequestException(
        'TakeDeals did not return an eligible tracking link for this destination URL.',
      );
    }

    offer.resolvedTrackingUrl = applyCommissionModel(
      trackingLink,
      offer.commissionModel,
    );
    offer.linkResolvedAt = new Date();
    offer.lastLinkValidatedAt = new Date();

    return this.offerRepository.save(offer);
  }

  /**
   * Resolve a product URL before an MCOM offer is created. This keeps a failed
   * resolution from leaving a publishable-looking draft behind.
   */
  async resolveUrl(dto: ResolveTakedealsLinkDto): Promise<{
    destinationUrl: string;
    resolvedTrackingUrl: string;
    imageUrl?: string;
    subId: string;
    commissionModel: string;
  }> {
    if (!isSafeHttpUrl(dto.destinationUrl)) {
      throw new BadRequestException('A safe destination URL is required.');
    }

    const merchant = await this.merchantRepository.findOne({
      where: { externalMerchantId: dto.externalMerchantId },
    });
    if (!merchant || merchant.mcomStatus !== 'accepted') {
      throw new BadRequestException(
        'Only an approved merchant can provide affiliate products.',
      );
    }
    if (!merchant.isActive) {
      throw new BadRequestException(
        'This merchant is inactive upstream and cannot provide products.',
      );
    }

    const subId = await this.generateSubId(dto.placement);
    const response = await this.client.resolveLink({
      targetUrl: dto.destinationUrl,
      subId,
      sourceId: dto.externalProgramId || this.requireSourceId(),
    });
    const trackingLink = this.extractTrackingLink(response);
    if (!trackingLink) {
      throw new BadRequestException(
        'TakeDeals did not return an eligible affiliate link for this URL.',
      );
    }

    const imageUrl = this.extractImageUrl(response);

    return {
      destinationUrl: dto.destinationUrl,
      resolvedTrackingUrl: applyCommissionModel(
        trackingLink,
        dto.commissionModel,
      ),
      imageUrl,
      subId,
      commissionModel: dto.commissionModel ?? 'auto',
    };
  }

  private extractTrackingLink(response: RawRecord): string | undefined {
    const link = response.tracking_link ?? response.trackingLink;
    return isSafeHttpUrl(link) ? link : undefined;
  }

  private extractImageUrl(response: RawRecord): string | undefined {
    const candidates = [
      response.image,
      response.image_url,
      response.imageUrl,
      response.merchant_image_url,
    ];
    for (const candidate of candidates) {
      if (isSafeHttpUrl(candidate)) return candidate;
    }
    return undefined;
  }

  /**
   * Keep the subId short enough for both the resolver and reports, and include
   * the placement so TakeDeals actions can be attributed beyond the offer.
   */
  async generateSubId(placement?: string): Promise<string> {
    const safePlacement = (placement ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 8);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const suffix = randomBytes(4).toString('hex');
      const candidate = safePlacement
        ? `${TAKEDEALS_SUBID_PREFIX}${safePlacement}_${suffix}`
        : `${TAKEDEALS_SUBID_PREFIX}${randomBytes(5).toString('hex')}`;
      if (candidate.length > TAKEDEALS_SUBID_MAX_LENGTH) continue;
      const exists = await this.offerRepository.findOne({
        where: { subId: candidate },
      });
      if (!exists) return candidate;
    }
    throw new BadRequestException('Could not allocate a TakeDeals subId.');
  }

  /**
   * TakeDeals' catalogue endpoints require the publisher Source ID shown in
   * My Sources. The token alone is not enough.
   */
  private requireSourceId(): string {
    const sourceId = this.client.sourceId;
    if (!sourceId) {
      throw new BadRequestException(
        'TakeDeals Source ID is not configured. Add TAKEDEALS_SOURCE_ID to the API environment.',
      );
    }
    return sourceId;
  }

  @Cron('35 2 * * *')
  async scheduledMerchantSync(): Promise<void> {
    if (!this.enabled || !this.client.isConfigured) return;
    try {
      const result = await this.syncMerchants();
      this.logger.log(
        `TakeDeals merchant sync: ${result.received} received, ${result.created} new, ${result.updated} updated.`,
      );
    } catch (error) {
      this.logger.error(
        `TakeDeals merchant sync failed: ${this.errorMessage(error)}`,
      );
    }
  }

  @Cron('45 2 * * *')
  async scheduledCouponSync(): Promise<void> {
    if (!this.enabled || !this.client.isConfigured) return;
    try {
      const result = await this.syncCoupons();
      this.logger.log(
        `TakeDeals coupon sync: ${result.received} received, ${result.created} new, ${result.updated} updated.`,
      );
    } catch (error) {
      this.logger.error(
        `TakeDeals coupon sync failed: ${this.errorMessage(error)}`,
      );
    }
  }

  @Cron('35 3 * * *')
  async scheduledReportSync(): Promise<void> {
    if (!this.enabled || !this.client.isConfigured) return;
    try {
      const result = await this.syncReports();
      this.logger.log(
        `TakeDeals report sync: ${result.received} records, ${result.created} new, ${result.updated} updated.`,
      );
    } catch (error) {
      this.logger.error(
        `TakeDeals report sync failed: ${this.errorMessage(error)}`,
      );
    }
  }

  private async run(
    type: TakedealsSyncRunType,
    work: () => Promise<Omit<SyncResult, 'type'>>,
  ): Promise<SyncResult> {
    const run = await this.syncRunRepository.save(
      this.syncRunRepository.create({
        type,
        status: 'running',
        startedAt: new Date(),
      }),
    );

    try {
      const result = await work();
      await this.syncRunRepository.update(run.id, {
        status: 'success',
        finishedAt: new Date(),
        itemsReceived: result.received,
        itemsCreated: result.created,
        itemsUpdated: result.updated,
        itemsFailed: result.failed,
      });
      return { type, ...result };
    } catch (error) {
      await this.syncRunRepository.update(run.id, {
        status: 'failed',
        finishedAt: new Date(),
        errorMessage: this.errorMessage(error),
      });
      throw error;
    }
  }

  private formatDate(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
