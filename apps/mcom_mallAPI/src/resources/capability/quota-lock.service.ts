import { Injectable } from '@nestjs/common';
import { DataSource, ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import {
  CapabilityConfig,
  CapabilityQuotas,
} from './interfaces/capability-config.interface';

export type QuotaResourceKey =
  | 'products'
  | 'services'
  | 'coupons'
  | 'vouchers'
  | 'giftCards'
  | 'loyaltyPrograms'
  | 'promotionalProductImports'
  | 'promotionalServiceImports';

export interface QuotaUsage {
  allowed: boolean;
  used: number;
  locked: number;
  total: number;
  limit: number;
  remaining: number;
  unlimited: boolean;
  canCreate: boolean;
}

export interface CapabilityUsageResources
  extends Record<QuotaResourceKey, QuotaUsage> {
  featuredListings: QuotaUsage;
  imagesPerListing: {
    limit: number;
    unlimited: boolean;
  };
}

interface QuotaRow {
  id: string;
  resourceType: string;
  createdAt: string | Date;
}

interface QuotaResourceDefinition {
  key: QuotaResourceKey;
  lockTypes: string[];
  allowKey: keyof CapabilityQuotas;
  limitKey: keyof CapabilityQuotas;
  loadRows(userId: string): Promise<QuotaRow[]>;
}

const LOCK_TYPES = {
  product: 'product',
  service: 'service',
  coupon: 'coupon',
  couponProduct: 'coupon_product',
  voucher: 'voucher_product',
  giftCard: 'gift_card_template',
  loyalty: 'loyalty_offer',
  promoProduct: 'promotional_product_import',
  promoService: 'promotional_service_import',
} as const;

@Injectable()
export class QuotaLockService {
  constructor(private readonly dataSource: DataSource) {}

  private readonly definitions: QuotaResourceDefinition[] = [
    {
      key: 'products',
      lockTypes: [LOCK_TYPES.product],
      allowKey: 'allowProductListing',
      limitKey: 'maxProducts',
      loadRows: (userId) => this.loadProductRows(userId),
    },
    {
      key: 'services',
      lockTypes: [LOCK_TYPES.service],
      allowKey: 'allowServiceListing',
      limitKey: 'maxServices',
      loadRows: (userId) => this.loadServiceRows(userId),
    },
    {
      key: 'coupons',
      lockTypes: [LOCK_TYPES.coupon, LOCK_TYPES.couponProduct],
      allowKey: 'allowCouponCreation',
      limitKey: 'maxCouponTemplates',
      loadRows: (userId) => this.loadCouponRows(userId),
    },
    {
      key: 'vouchers',
      lockTypes: [LOCK_TYPES.voucher],
      allowKey: 'allowVoucherCreation',
      limitKey: 'maxVoucherTemplates',
      loadRows: (userId) => this.loadVoucherRows(userId),
    },
    {
      key: 'giftCards',
      lockTypes: [LOCK_TYPES.giftCard],
      allowKey: 'allowGiftCardCreation',
      limitKey: 'maxGiftCardTemplates',
      loadRows: (userId) => this.loadGiftCardRows(userId),
    },
    {
      key: 'loyaltyPrograms',
      lockTypes: [LOCK_TYPES.loyalty],
      allowKey: 'allowLoyaltyPrograms',
      limitKey: 'maxLoyaltyPrograms',
      loadRows: (userId) => this.loadLoyaltyRows(userId),
    },
    {
      key: 'promotionalProductImports',
      lockTypes: [LOCK_TYPES.promoProduct],
      allowKey: 'allowPromotionalProductImports',
      limitKey: 'maxPromotionalProductImports',
      loadRows: (userId) => this.loadPromoImportRows(userId, 'product'),
    },
    {
      key: 'promotionalServiceImports',
      lockTypes: [LOCK_TYPES.promoService],
      allowKey: 'allowPromotionalServiceImports',
      limitKey: 'maxPromotionalServiceImports',
      loadRows: (userId) => this.loadPromoImportRows(userId, 'service'),
    },
  ];

  /** Compute usage for every resource without writing locks. */
  async getUsage(
    userId: string,
    config: CapabilityConfig,
  ): Promise<CapabilityUsageResources> {
    const entries = await Promise.all(
      this.definitions.map(async (definition) => {
        const { usage } = await this.computeResource(
          userId,
          config,
          definition,
        );
        return [definition.key, usage] as const;
      }),
    );

    const resources = Object.fromEntries(entries) as Record<
      QuotaResourceKey,
      QuotaUsage
    >;

    const [featuredListings, imagesPerListing] = await Promise.all([
      this.getFeaturedUsage(userId, config),
      Promise.resolve({
        limit: config.quotas.maxImagesPerListing,
        unlimited: config.quotas.maxImagesPerListing === -1,
      }),
    ]);

    return {
      ...resources,
      featuredListings,
      imagesPerListing,
    };
  }

  /** Compute usage for a single resource (used by create/update guards). */
  async getResourceUsage(
    userId: string,
    config: CapabilityConfig,
    key: QuotaResourceKey,
  ): Promise<QuotaUsage | null> {
    const definition = this.definitions.find((item) => item.key === key);
    if (!definition) return null;
    const { usage } = await this.computeResource(userId, config, definition);
    return usage;
  }

  /**
   * Recompute and persist the locked set for a user. Idempotent: every call
   * replaces the user's rows for the affected resource types.
   */
  async recomputeForUser(
    userId: string,
    config: CapabilityConfig,
  ): Promise<CapabilityUsageResources> {
    const results = await Promise.all(
      this.definitions.map(async (definition) => {
        const computed = await this.computeResource(userId, config, definition);
        return { definition, ...computed };
      }),
    );

    await this.dataSource.transaction(async (manager) => {
      for (const result of results) {
        await this.replaceLocks(
          manager,
          userId,
          result.definition.lockTypes,
          result.lockedRows,
          result.reason,
        );
      }
    });

    const resources = Object.fromEntries(
      results.map((result) => [result.definition.key, result.usage]),
    ) as Record<QuotaResourceKey, QuotaUsage>;

    const [featuredListings, imagesPerListing] = await Promise.all([
      this.getFeaturedUsage(userId, config),
      Promise.resolve({
        limit: config.quotas.maxImagesPerListing,
        unlimited: config.quotas.maxImagesPerListing === -1,
      }),
    ]);

    return {
      ...resources,
      featuredListings,
      imagesPerListing,
    };
  }

  async getLockedIdSetForUser(
    userId: string,
    resourceTypes: string[],
  ): Promise<Set<string>> {
    if (resourceTypes.length === 0) return new Set();
    const placeholders = resourceTypes.map((_, index) => `$${index + 2}`);
    const rows: Array<{ resourceId: string }> = await this.dataSource.query(
      `SELECT "resourceId"
         FROM "resource_quota_locks"
        WHERE "userId" = $1
          AND "resourceType" IN (${placeholders.join(', ')})`,
      [userId, ...resourceTypes],
    );
    return new Set(rows.map((row) => row.resourceId));
  }

  /** Attach `quotaLocked` to owner-facing rows without changing the entity. */
  async annotateRows<T extends { id: string }>(
    userId: string,
    resourceTypes: string[],
    rows: T[],
  ): Promise<Array<T & { quotaLocked: boolean }>> {
    if (rows.length === 0) return [];
    const locked = await this.getLockedIdSetForUser(userId, resourceTypes);
    return rows.map((row) =>
      Object.assign(row, { quotaLocked: locked.has(row.id) }),
    );
  }

  /** All locked ids of a type, regardless of owner. Used by public caches. */
  async getAllLockedIdSet(resourceType: string): Promise<Set<string>> {
    const rows: Array<{ resourceId: string }> = await this.dataSource.query(
      `SELECT "resourceId"
         FROM "resource_quota_locks"
        WHERE "resourceType" = $1`,
      [resourceType],
    );
    return new Set(rows.map((row) => row.resourceId));
  }

  /**
   * Add a NOT EXISTS guard to a public query builder. The alias must be the
   * entity alias that has the resource id column.
   */
  applyLockExclusion<T extends ObjectLiteral>(
    queryBuilder: SelectQueryBuilder<T>,
    alias: string,
    resourceType: string,
  ): SelectQueryBuilder<T> {
    const parameter = `quotaLockType_${resourceType.replace(/[^a-z0-9_]/gi, '_')}`;
    return queryBuilder.andWhere(
      `NOT EXISTS (
        SELECT 1 FROM "resource_quota_locks" ql
        WHERE ql."resourceType" = :${parameter}
          AND ql."resourceId" = "${alias}"."id"
      )`,
      { [parameter]: resourceType },
    );
  }

  private async computeResource(
    userId: string,
    config: CapabilityConfig,
    definition: QuotaResourceDefinition,
  ): Promise<{
    usage: QuotaUsage;
    lockedRows: QuotaRow[];
    reason: 'over_limit' | 'not_allowed';
  }> {
    const rows = await definition.loadRows(userId);
    const allowed = Boolean(config.quotas[definition.allowKey]);
    const limit = Number(config.quotas[definition.limitKey] ?? 0);

    let active: QuotaRow[];
    let locked: QuotaRow[];
    let reason: 'over_limit' | 'not_allowed' = 'over_limit';

    if (!allowed) {
      active = [];
      locked = rows;
      reason = 'not_allowed';
    } else if (limit === -1) {
      active = rows;
      locked = [];
    } else {
      const safeLimit = Math.max(0, limit);
      active = rows.slice(0, safeLimit);
      locked = rows.slice(safeLimit);
    }

    return {
      usage: {
        allowed,
        used: active.length,
        locked: locked.length,
        total: rows.length,
        limit,
        remaining: limit === -1 ? -1 : Math.max(0, limit - active.length),
        unlimited: limit === -1,
        canCreate: allowed && (limit === -1 || active.length < limit),
      },
      lockedRows: locked,
      reason,
    };
  }

  private async replaceLocks(
    manager: { query: (sql: string, parameters?: unknown[]) => Promise<unknown> },
    userId: string,
    resourceTypes: string[],
    lockedRows: QuotaRow[],
    reason: 'over_limit' | 'not_allowed',
  ): Promise<void> {
    if (resourceTypes.length === 0) return;
    const placeholders = resourceTypes.map((_, index) => `$${index + 2}`);
    await manager.query(
      `DELETE FROM "resource_quota_locks"
        WHERE "userId" = $1
          AND "resourceType" IN (${placeholders.join(', ')})`,
      [userId, ...resourceTypes],
    );

    if (lockedRows.length === 0) return;

    const parameters: unknown[] = [];
    const tuples = lockedRows.map((row, index) => {
      const offset = index * 4;
      parameters.push(userId, row.resourceType, row.id, reason);
      return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4})`;
    });

    await manager.query(
      `INSERT INTO "resource_quota_locks"
        ("userId", "resourceType", "resourceId", "reason")
       VALUES ${tuples.join(', ')}
       ON CONFLICT ("resourceType", "resourceId")
       DO UPDATE SET
         "userId" = EXCLUDED."userId",
         "reason" = EXCLUDED."reason",
         "lockedAt" = now(),
         "updated_at" = now()`,
      parameters,
    );
  }

  private async loadProductRows(userId: string): Promise<QuotaRow[]> {
    const rows: Array<{ id: string; createdAt: string | Date }> =
      await this.dataSource.query(
        `SELECT p.id, p.created_at AS "createdAt"
           FROM "Products" p
           INNER JOIN "businesses" b ON b.id = p."businessId"
          WHERE b."userId" = $1
            AND p.deleted_at IS NULL
          ORDER BY p.created_at DESC`,
        [userId],
      );
    return rows.map((row) => ({
      ...row,
      resourceType: LOCK_TYPES.product,
    }));
  }

  private async loadServiceRows(userId: string): Promise<QuotaRow[]> {
    const rows: Array<{ id: string; createdAt: string | Date }> =
      await this.dataSource.query(
        `SELECT s.id, s.created_at AS "createdAt"
           FROM "services" s
           INNER JOIN "businesses" b ON b.id = s."businessId"
          WHERE b."userId" = $1
            AND s.deleted_at IS NULL
          ORDER BY s.created_at DESC`,
        [userId],
      );
    return rows.map((row) => ({
      ...row,
      resourceType: LOCK_TYPES.service,
    }));
  }

  private async loadCouponRows(userId: string): Promise<QuotaRow[]> {
    const [coupons, couponProducts]: [
      Array<{ id: string; createdAt: string | Date }>,
      Array<{ id: string; createdAt: string | Date }>,
    ] = await Promise.all([
      this.dataSource.query(
        `SELECT c.id, c.created_at AS "createdAt"
           FROM "coupons" c
           INNER JOIN "businesses" b ON b.id = c."businessId"
          WHERE b."userId" = $1
            AND c.deleted_at IS NULL
          ORDER BY c.created_at DESC`,
        [userId],
      ),
      this.dataSource.query(
        `SELECT cp.id, cp."createdAt" AS "createdAt"
           FROM "coupon_products" cp
          WHERE cp."userId" = $1
            AND cp."deletedAt" IS NULL
          ORDER BY cp."createdAt" DESC`,
        [userId],
      ),
    ]);

    return [
      ...coupons.map((row) => ({
        ...row,
        resourceType: LOCK_TYPES.coupon,
      })),
      ...couponProducts.map((row) => ({
        ...row,
        resourceType: LOCK_TYPES.couponProduct,
      })),
    ].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  private async loadVoucherRows(userId: string): Promise<QuotaRow[]> {
    const rows: Array<{ id: string; createdAt: string | Date }> =
      await this.dataSource.query(
        `SELECT v.id, v."createdAt" AS "createdAt"
           FROM "voucher_products" v
          WHERE v."userId" = $1
            AND (v.status IS NULL OR v.status <> 'archived')
          ORDER BY v."createdAt" DESC`,
        [userId],
      );
    return rows.map((row) => ({
      ...row,
      resourceType: LOCK_TYPES.voucher,
    }));
  }

  private async loadGiftCardRows(userId: string): Promise<QuotaRow[]> {
    const rows: Array<{ id: string; createdAt: string | Date }> =
      await this.dataSource.query(
        `SELECT t.id, t.created_at AS "createdAt"
           FROM "gift_card_templates" t
          WHERE t."ownerId" = $1
            AND t.deleted_at IS NULL
          ORDER BY t.created_at DESC`,
        [userId],
      );
    return rows.map((row) => ({
      ...row,
      resourceType: LOCK_TYPES.giftCard,
    }));
  }

  private async loadLoyaltyRows(userId: string): Promise<QuotaRow[]> {
    const rows: Array<{ id: string; createdAt: string | Date }> =
      await this.dataSource.query(
        `SELECT o.id, o.created_at AS "createdAt"
           FROM "offers" o
          WHERE o."userId" = $1
            AND o.deleted_at IS NULL
          ORDER BY o.created_at DESC`,
        [userId],
      );
    return rows.map((row) => ({
      ...row,
      resourceType: LOCK_TYPES.loyalty,
    }));
  }

  private async loadPromoImportRows(
    userId: string,
    offeringType: 'product' | 'service',
  ): Promise<QuotaRow[]> {
    const resourceType =
      offeringType === 'service'
        ? LOCK_TYPES.promoService
        : LOCK_TYPES.promoProduct;
    const rows: Array<{ id: string; createdAt: string | Date }> =
      await this.dataSource.query(
        `SELECT bpo.id, bpo."importedAt" AS "createdAt"
           FROM "business_promotion_offers" bpo
           INNER JOIN "businesses" b ON b.id = bpo."businessId"
           INNER JOIN "promotional_offers" po ON po.id = bpo."offerId"
          WHERE b."userId" = $1
            AND bpo."isActive" = true
            AND bpo.deleted_at IS NULL
            AND po."offeringType" = $2
          ORDER BY bpo."importedAt" DESC`,
        [userId, offeringType],
      );
    return rows.map((row) => ({ ...row, resourceType }));
  }

  private async getFeaturedUsage(
    userId: string,
    config: CapabilityConfig,
  ): Promise<QuotaUsage> {
    const [productRows, serviceRows]: [
      Array<{ count: string }>,
      Array<{ count: string }>,
    ] = await Promise.all([
        this.dataSource.query(
          `SELECT count(*)::text AS count
             FROM "Products" p
             INNER JOIN "businesses" b ON b.id = p."businessId"
            WHERE b."userId" = $1
              AND p."isFeatured" = true
              AND p.deleted_at IS NULL`,
          [userId],
        ),
        this.dataSource.query(
          `SELECT count(*)::text AS count
             FROM "services" s
             INNER JOIN "businesses" b ON b.id = s."businessId"
            WHERE b."userId" = $1
              AND s."isFeatured" = true
              AND s.deleted_at IS NULL`,
          [userId],
        ),
      ]);

    const used =
      Number(productRows[0]?.count ?? 0) + Number(serviceRows[0]?.count ?? 0);
    const limit = config.quotas.featuredListingAllowance;
    return {
      allowed: true,
      used,
      locked: limit === -1 ? 0 : Math.max(0, used - limit),
      total: used,
      limit,
      remaining: limit === -1 ? -1 : Math.max(0, limit - used),
      unlimited: limit === -1,
      canCreate: limit === -1 || used < limit,
    };
  }
}
