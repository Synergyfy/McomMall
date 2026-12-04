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

export type TakedealsSyncTriggerType =
  | 'merchants'
  | 'coupons'
  | 'reports'
  | 'all';

const SYNC_CHUNK_SIZE = 500;

function chunks<T>(items: T[], size = SYNC_CHUNK_SIZE): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    out.push(items.slice(index, index + size));
  }
  return out;
}

@Injectable()
export class TakedealsSyncService {
  private readonly logger = new Logger(TakedealsSyncService.name);
  private activeSync: {
    type: TakedealsSyncTriggerType;
    startedAt: Date;
  } | null = null;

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

  get syncing(): boolean {
    return this.activeSync !== null;
  }

  get activeSyncType(): TakedealsSyncTriggerType | null {
    return this.activeSync?.type ?? null;
  }

  /**
   * Start a sync without blocking the request. The admin trigger and the cron
   * schedule both use this entry point; a second trigger while a sync is
   * already running is rejected instead of starting a parallel write.
   */
  startSync(type: TakedealsSyncTriggerType): {
    started: boolean;
    type: TakedealsSyncTriggerType;
    message: string;
  } {
    if (this.activeSync) {
      return {
        started: false,
        type,
        message: `A TakeDeals ${this.activeSync.type} sync is already running.`,
      };
    }

    this.activeSync = { type, startedAt: new Date() };
    void this.runInBackground(type);

    return {
      started: true,
      type,
      message: `TakeDeals ${type} sync started in the background.`,
    };
  }

  private async runInBackground(type: TakedealsSyncTriggerType): Promise<void> {
    try {
      await this.markStaleRuns();
      if (type === 'all') {
        await this.syncAll();
      } else if (type === 'merchants') {
        await this.syncMerchants();
      } else if (type === 'coupons') {
        await this.syncCoupons();
      } else {
        await this.syncReports();
      }
      this.logger.log(`TakeDeals ${type} sync completed.`);
    } catch (error) {
      this.logger.error(
        `TakeDeals ${type} sync failed: ${this.errorMessage(error)}`,
      );
    } finally {
      this.activeSync = null;
    }
  }

  /**
   * A process restart can leave a `running` row behind. Since the API runs a
   * single instance, any running row at the start of a new job is stale.
   */
  private async markStaleRuns(): Promise<void> {
    await this.syncRunRepository
      .createQueryBuilder()
      .update()
      .set({
        status: 'failed',
        finishedAt: new Date(),
        errorMessage: 'Sync interrupted before completion.',
      })
      .where('status = :status', { status: 'running' })
      .execute();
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

      const mapped = this.dedupe(
        rows
          .map(mapMerchant)
          .filter(
            (item): item is NonNullable<ReturnType<typeof mapMerchant>> =>
              item !== null,
          ),
        'externalMerchantId',
      );
      const failed = rows.length - mapped.length;
      const existing = new Set(
        (
          await this.merchantRepository.find({
            select: ['externalMerchantId'],
          })
        ).map((merchant) => merchant.externalMerchantId),
      );
      const created = mapped.filter(
        (merchant) => !existing.has(merchant.externalMerchantId),
      ).length;
      const updated = mapped.length - created;

      for (const part of chunks(mapped)) {
        await this.merchantRepository.upsert(part, ['externalMerchantId']);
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
      const merchantIdByExternal = new Map(
        (
          await this.merchantRepository.find({
            select: ['id', 'externalMerchantId'],
          })
        ).map((merchant) => [merchant.externalMerchantId, merchant.id]),
      );

      const payloads = this.dedupe(
        rows
          .map(mapCoupon)
          .filter(
            (item): item is NonNullable<ReturnType<typeof mapCoupon>> =>
              item !== null,
          )
          .map((coupon) => ({
            ...coupon,
            merchantId: coupon.externalMerchantId
              ? (merchantIdByExternal.get(coupon.externalMerchantId) ?? null)
              : null,
          })),
        'externalCouponId',
      );
      const failed = rows.length - payloads.length;
      const existing = new Set(
        (
          await this.couponRepository.find({
            select: ['externalCouponId'],
          })
        ).map((coupon) => coupon.externalCouponId),
      );
      const created = payloads.filter(
        (coupon) => !existing.has(coupon.externalCouponId),
      ).length;
      const updated = payloads.length - created;

      for (const part of chunks(payloads)) {
        await this.couponRepository.upsert(part, ['externalCouponId']);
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
        limit: 500,
      });

      const mapped = this.dedupe(
        actionRows
          .map(mapAction)
          .filter(
            (item): item is NonNullable<ReturnType<typeof mapAction>> =>
              item !== null,
          ),
        'actionId',
      );
      const failed = actionRows.length - mapped.length;
      const existing = new Set(
        (
          await this.actionRepository.find({
            select: ['actionId'],
          })
        ).map((action) => action.actionId),
      );
      const created = mapped.filter(
        (action) => !existing.has(action.actionId),
      ).length;
      const updated = mapped.length - created;

      for (const part of chunks(mapped)) {
        await this.actionRepository.upsert(part, ['actionId']);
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
  scheduledMerchantSync(): void {
    if (!this.enabled || !this.client.isConfigured) return;
    const result = this.startSync('merchants');
    this.logger.log(result.message);
  }

  @Cron('45 2 * * *')
  scheduledCouponSync(): void {
    if (!this.enabled || !this.client.isConfigured) return;
    const result = this.startSync('coupons');
    this.logger.log(result.message);
  }

  @Cron('35 3 * * *')
  scheduledReportSync(): void {
    if (!this.enabled || !this.client.isConfigured) return;
    const result = this.startSync('reports');
    this.logger.log(result.message);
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

  private dedupe<T>(items: T[], key: keyof T): T[] {
    const byKey = new Map<T[keyof T], T>();
    for (const item of items) {
      byKey.set(item[key], item);
    }
    return Array.from(byKey.values());
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
