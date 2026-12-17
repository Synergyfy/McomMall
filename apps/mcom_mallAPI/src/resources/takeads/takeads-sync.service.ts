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
import { ResolveTakeadsLinkDto } from './dto/takeads-offer.dto';
import { TakeadsClient } from './takeads.client';
import {
  applyCommissionModel,
  mapAction,
  mapClickReport,
  mapCoupon,
  mapMerchant,
  isSafeHttpUrl,
  RawRecord,
} from './takeads.mapper';
import { TakeadsAction } from './entities/takeads-action.entity';
import { TakeadsClickReport } from './entities/takeads-click-report.entity';
import { TakeadsCoupon } from './entities/takeads-coupon.entity';
import { TakeadsMerchant } from './entities/takeads-merchant.entity';
import { TakeadsOffer } from './entities/takeads-offer.entity';
import {
  TakeadsSyncRun,
  TakeadsSyncRunType,
} from './entities/takeads-sync-run.entity';
import {
  TAKEADS_SUBID_MAX_LENGTH,
  TAKEADS_SUBID_PREFIX,
} from './takeads.constants';

export interface SyncResult {
  type: TakeadsSyncRunType;
  received: number;
  created: number;
  updated: number;
  failed: number;
}

export type TakeadsSyncTriggerType =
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
export class TakeadsSyncService {
  private readonly logger = new Logger(TakeadsSyncService.name);
  private activeSync: { type: TakeadsSyncTriggerType; startedAt: Date } | null =
    null;

  constructor(
    private readonly client: TakeadsClient,
    @InjectRepository(TakeadsMerchant)
    private readonly merchantRepository: Repository<TakeadsMerchant>,
    @InjectRepository(TakeadsCoupon)
    private readonly couponRepository: Repository<TakeadsCoupon>,
    @InjectRepository(TakeadsOffer)
    private readonly offerRepository: Repository<TakeadsOffer>,
    @InjectRepository(TakeadsClickReport)
    private readonly clickReportRepository: Repository<TakeadsClickReport>,
    @InjectRepository(TakeadsAction)
    private readonly actionRepository: Repository<TakeadsAction>,
    @InjectRepository(TakeadsSyncRun)
    private readonly syncRunRepository: Repository<TakeadsSyncRun>,
  ) {}

  get enabled(): boolean {
    return process.env.TAKEADS_SYNC_ENABLED !== 'false';
  }

  get syncing(): boolean {
    return this.activeSync !== null;
  }

  get activeSyncType(): TakeadsSyncTriggerType | null {
    return this.activeSync?.type ?? null;
  }

  /**
   * Start a sync without blocking the request. The admin trigger and the cron
   * schedule both use this entry point; a second trigger while a sync is
   * already running is rejected instead of starting a parallel write.
   */
  startSync(type: TakeadsSyncTriggerType): {
    started: boolean;
    type: TakeadsSyncTriggerType;
    message: string;
  } {
    if (this.activeSync) {
      return {
        started: false,
        type,
        message: `A TakeAds ${this.activeSync.type} sync is already running.`,
      };
    }

    this.activeSync = { type, startedAt: new Date() };
    void this.runInBackground(type);

    return {
      started: true,
      type,
      message: `TakeAds ${type} sync started in the background.`,
    };
  }

  private async runInBackground(type: TakeadsSyncTriggerType): Promise<void> {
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
      this.logger.log(`TakeAds ${type} sync completed.`);
    } catch (error) {
      this.logger.error(
        `TakeAds ${type} sync failed: ${this.errorMessage(error)}`,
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
      const rows = await this.client.fetchAllMerchants({ limit: 500 });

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
      // TakeAds caps the coupon catalog at 100 rows per page.
      const rows = await this.client.fetchAllCoupons({ limit: 100 });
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
   * Pull the last `days` of click aggregates and action records. Rows are
   * upserted so status corrections and late updates replace earlier values.
   */
  async syncReports(days = 7): Promise<SyncResult> {
    return this.run('reports', async () => {
      const now = new Date();
      const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
      const dateFrom = this.formatDate(from);
      const dateTo = this.formatDate(now);

      const clickRows = await this.client.fetchAllClickReports({
        dateFrom,
        dateTo,
      });
      const actionRows = await this.client.fetchAllActions({
        updatedAtFrom: from.toISOString(),
        updatedAtTo: now.toISOString(),
        limit: 500,
      });

      const clickReports = this.dedupe(
        clickRows
          .map(mapClickReport)
          .filter(
            (item): item is NonNullable<ReturnType<typeof mapClickReport>> =>
              item !== null,
          ),
        'reportKey',
      );
      const actions = this.dedupe(
        actionRows
          .map(mapAction)
          .filter(
            (item): item is NonNullable<ReturnType<typeof mapAction>> =>
              item !== null,
          ),
        'actionId',
      );

      const failed =
        clickRows.length -
        clickReports.length +
        (actionRows.length - actions.length);

      const [existingReports, existingActions] = await Promise.all([
        this.clickReportRepository.find({ select: ['reportKey'] }),
        this.actionRepository.find({ select: ['actionId'] }),
      ]);
      const existingReportKeys = new Set(
        existingReports.map((report) => report.reportKey),
      );
      const existingActionIds = new Set(
        existingActions.map((action) => action.actionId),
      );
      const created =
        clickReports.filter(
          (report) => !existingReportKeys.has(report.reportKey),
        ).length +
        actions.filter((action) => !existingActionIds.has(action.actionId))
          .length;
      const updated = clickReports.length + actions.length - created;

      for (const part of chunks(clickReports)) {
        await this.clickReportRepository.upsert(part, ['reportKey']);
      }
      for (const part of chunks(actions)) {
        await this.actionRepository.upsert(part, ['actionId']);
      }

      return {
        received: clickRows.length + actionRows.length,
        created,
        updated,
        failed,
      };
    });
  }

  /**
   * Resolve an offer's destination URL into a TakeAds tracking link and store
   * it. An empty `data` response means there is no eligible offer; that must
   * never be published as a monetised item.
   */
  async resolveOfferLink(offerId: string): Promise<TakeadsOffer> {
    const offer = await this.offerRepository.findOne({ where: { id: offerId } });
    if (!offer) {
      throw new NotFoundException('TakeAds offer not found');
    }

    if (!offer.subId) {
      offer.subId = await this.generateSubId();
    }

    // Coupon offers can already carry the tracking link supplied by TakeAds.
    // Re-resolving that tracking URL is not supported and is unnecessary.
    if (isSafeHttpUrl(offer.resolvedTrackingUrl)) {
      return offer;
    }

    const response = await this.client.resolveLinks(
      [offer.destinationUrl],
      offer.subId,
      true,
    );

    const match = (response.data ?? []).find((item: RawRecord) =>
      isSafeHttpUrl(item.trackingLink),
    );

    if (!match) {
      throw new BadRequestException(
        'TakeAds did not return an eligible offer for this destination URL.',
      );
    }

    offer.resolvedTrackingUrl = applyCommissionModel(
      String(match.trackingLink),
      offer.commissionModel,
    );
    offer.linkResolvedAt = new Date();
    offer.lastLinkValidatedAt = new Date();
    if (!offer.images?.length && typeof match.imageUrl === 'string') {
      offer.images = [match.imageUrl];
      offer.imageSource = offer.imageSource || 'takeads-resolve';
    }

    return this.offerRepository.save(offer);
  }

  /**
   * Resolve a product URL before an MCOM offer is created. This keeps a failed
   * resolution from leaving a publishable-looking draft behind, and preserves
   * the returned subId so it can identify this exact offer and placement when
   * TakeAds reports clicks and actions.
   */
  async resolveUrl(dto: ResolveTakeadsLinkDto): Promise<{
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
    const response = await this.client.resolveLinks(
      [dto.destinationUrl],
      subId,
      true,
    );
    const match = (response.data ?? []).find((item: RawRecord) =>
      isSafeHttpUrl(item.trackingLink),
    );
    if (!match) {
      throw new BadRequestException(
        'TakeAds did not return an eligible affiliate link for this URL.',
      );
    }

    return {
      destinationUrl: dto.destinationUrl,
      resolvedTrackingUrl: applyCommissionModel(
        String(match.trackingLink),
        dto.commissionModel,
      ),
      imageUrl:
        typeof match.imageUrl === 'string' && isSafeHttpUrl(match.imageUrl)
          ? match.imageUrl
          : undefined,
      subId,
      commissionModel: dto.commissionModel ?? 'auto',
    };
  }

  /**
   * Keep the subId short enough for both the resolver and click reports, and
   * include the placement so TakeAds actions can be attributed beyond the
   * offer itself. Only safe characters are used.
   */
  async generateSubId(placement?: string): Promise<string> {
    const safePlacement = (placement ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 8);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const suffix = randomBytes(4).toString('hex');
      const candidate = safePlacement
        ? `${TAKEADS_SUBID_PREFIX}${safePlacement}_${suffix}`
        : `${TAKEADS_SUBID_PREFIX}${randomBytes(5).toString('hex')}`;
      if (candidate.length > TAKEADS_SUBID_MAX_LENGTH) continue;
      const exists = await this.offerRepository.findOne({
        where: { subId: candidate },
      });
      if (!exists) return candidate;
    }
    throw new BadRequestException('Could not allocate a TakeAds subId.');
  }

  @Cron('30 2 * * *')
  scheduledMerchantSync(): void {
    if (!this.enabled || !this.client.isPlatformConfigured) return;
    const result = this.startSync('merchants');
    this.logger.log(result.message);
  }

  @Cron('40 2 * * *')
  scheduledCouponSync(): void {
    if (!this.enabled || !this.client.isPlatformConfigured) return;
    const result = this.startSync('coupons');
    this.logger.log(result.message);
  }

  @Cron('30 3 * * *')
  scheduledReportSync(): void {
    // Reporting uses a separate account key; do not poll with the platform
    // key, which is rejected by the stats API.
    if (!this.enabled || !this.client.hasDedicatedAccountKey) return;
    const result = this.startSync('reports');
    this.logger.log(result.message);
  }

  private async run(
    type: TakeadsSyncRunType,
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
