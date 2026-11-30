import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccessPassPlan } from '../entities/access-pass-plan.entity';
import { AccessPassPlanVisibility } from '../entities/access-pass-plan.entity';
import { CapabilityConfig } from '../../capability/interfaces/capability-config.interface';
import {
  CentralPlatformPackage,
  ResolvedCentralAccessPass,
} from './central-access-pass.types';

const DAY_MS = 86_400_000;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizePlatform(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function sanitizeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

function isUniqueViolation(err: any): boolean {
  return err?.code === '23505' || err?.driverError?.code === '23505';
}

/**
 * Maps a Central platform package onto the local access-pass catalogue.
 *
 * Central stores the catalogue `id` as `externalPlanId`. New bundles receive a
 * stable ID from the dedicated catalogue endpoint, while legacy bundles may
 * still carry the local plan UUID, slug or display name. All of those are
 * resolved here so an already-purchased pass keeps working.
 */
@Injectable()
export class CentralAccessPassMapper {
  private readonly logger = new Logger(CentralAccessPassMapper.name);

  constructor(
    @InjectRepository(AccessPassPlan)
    private readonly plans: Repository<AccessPassPlan>,
  ) {}

  async resolve(
    pkg: CentralPlatformPackage,
    now = new Date(),
  ): Promise<ResolvedCentralAccessPass | null> {
    if (!pkg || typeof pkg !== 'object') return null;

    const status = String(pkg.status ?? 'active')
      .trim()
      .toLowerCase();
    if (status && status !== 'active') return null;

    // `planType` is the reliable discriminator between an access pass and a
    // membership-bundled package. Packages with a different explicit type are
    // owned by the membership sync flow, not this one.
    const planType = String(pkg.planType ?? '')
      .trim()
      .toUpperCase();
    if (planType && planType !== 'ACCESS') return null;

    const externalPlanId =
      typeof pkg.externalPlanId === 'string'
        ? pkg.externalPlanId.trim() || null
        : null;
    const packageName =
      typeof pkg.packageName === 'string'
        ? pkg.packageName.trim()
        : typeof pkg.planName === 'string'
          ? pkg.planName.trim()
          : null;

    const mapped = await this.findPlan(externalPlanId, packageName);
    const packagePlatform = pkg.platform ?? pkg.platformName ?? null;
    const platformMatches = this.isMallPlatform(packagePlatform);

    // A resolvable local access-pass plan is a strong signal even when Central
    // uses a different display label for the platform.
    if (!mapped && !platformMatches) return null;

    const packageId = this.resolvePackageId(pkg, externalPlanId, packageName);
    if (!packageId) return null;

    const plan =
      mapped ??
      (await this.createSnapshotPlan({
        pkg,
        externalPlanId,
        packageName,
        packageId,
        now,
      }));

    const expiresAt = this.resolveExpiry(pkg, plan, now);
    if (!expiresAt) return null;

    return {
      package: pkg,
      plan,
      packageId,
      transactionId: `CENTRAL-${packageId}`,
      externalPlanId,
      expiresAt,
      createdSnapshot: !mapped,
    };
  }

  /** Package transaction ID used for idempotency and namespaced revocation. */
  resolveTransactionId(pkg: CentralPlatformPackage): string | null {
    if (!pkg || typeof pkg !== 'object') return null;
    const id =
      (typeof pkg.id === 'string' && pkg.id.trim()) ||
      (typeof pkg.packageId === 'string' && pkg.packageId.trim()) ||
      (typeof pkg.externalPlanId === 'string' && pkg.externalPlanId.trim()) ||
      (typeof pkg.packageName === 'string' && pkg.packageName.trim()) ||
      null;
    return id ? `CENTRAL-${id}` : null;
  }

  isMallPlatform(value: string | null | undefined): boolean {
    const normalized = normalizePlatform(value);
    if (!normalized) return false;
    return this.getPlatformAliases().has(normalized);
  }

  private getPlatformAliases(): Set<string> {
    const configured = (
      process.env.MCOM_PLATFORM_ALIASES ?? 'MCOM Mall,mall,mcom-mall,mcommall'
    )
      .split(',')
      .map(normalizePlatform)
      .filter(Boolean);

    if (process.env.SSO_CLIENT_ID) {
      configured.push(normalizePlatform(process.env.SSO_CLIENT_ID));
    }
    if (process.env.MCOM_CLIENT_ID) {
      configured.push(normalizePlatform(process.env.MCOM_CLIENT_ID));
    }

    return new Set(configured);
  }

  private async findPlan(
    externalPlanId: string | null,
    packageName: string | null,
  ): Promise<AccessPassPlan | null> {
    if (externalPlanId) {
      if (UUID_RE.test(externalPlanId)) {
        const byId = await this.plans.findOne({
          where: { id: externalPlanId },
        });
        if (byId) return byId;
      }

      const byExternal = await this.plans.findOne({
        where: { externalPlanId },
      });
      if (byExternal) return byExternal;

      const bySlug = await this.plans.findOne({
        where: { slug: externalPlanId.toLowerCase() },
      });
      if (bySlug) return bySlug;
    }

    if (packageName) {
      const byName = await this.plans
        .createQueryBuilder('plan')
        .where('LOWER(plan.name) = LOWER(:name)', { name: packageName })
        .getMany();
      // Only accept an unambiguous name match; otherwise a snapshot below is
      // safer than mapping a paid pass to the wrong catalogue entry.
      if (byName.length === 1) return byName[0];
    }

    return null;
  }

  private async createSnapshotPlan(input: {
    pkg: CentralPlatformPackage;
    externalPlanId: string | null;
    packageName: string | null;
    packageId: string;
    now: Date;
  }): Promise<AccessPassPlan> {
    const key = sanitizeSlug(
      input.externalPlanId || input.packageName || input.packageId,
    );
    const slug = `central-snapshot-${key || input.packageId.slice(0, 36)}`;

    const existing = input.externalPlanId
      ? await this.plans.findOne({
          where: { externalPlanId: input.externalPlanId },
        })
      : null;
    if (existing) return existing;

    const bySlug = await this.plans.findOne({ where: { slug } });
    if (bySlug) return bySlug;

    const expiresAt = this.parseDate(input.pkg.expiresAt);
    const durationDays = expiresAt
      ? Math.max(
          1,
          Math.ceil((expiresAt.getTime() - input.now.getTime()) / DAY_MS),
        )
      : 1;

    const limits =
      input.pkg.limits && typeof input.pkg.limits === 'object'
        ? input.pkg.limits
        : {};
    const configuration: CapabilityConfig = {
      quotas: { ...limits } as unknown as CapabilityConfig['quotas'],
      featureFlags: {} as CapabilityConfig['featureFlags'],
      disabledNavIds: [],
    };

    const plan = this.plans.create({
      name:
        input.packageName ||
        (typeof input.pkg.planName === 'string' && input.pkg.planName) ||
        'Central Access Pass',
      slug,
      description:
        'Snapshot created from an MCOM Central access-pass package whose ' +
        'catalogue plan is not available on MCOM Mall.',
      price: 0,
      currency: 'GBP',
      durationDays,
      features: [],
      configuration,
      isActive: false,
      purchaseEnabled: false,
      codeRedemptionEnabled: false,
      visibility: AccessPassPlanVisibility.HIDDEN,
      isSnapshot: true,
      externalPlanId: input.externalPlanId,
      metadata: {
        centralSnapshot: true,
        centralPackageId: input.packageId,
        createdAt: input.now.toISOString(),
      },
    });

    try {
      const saved = await this.plans.save(plan);
      this.logger.warn(
        `Created hidden access-pass snapshot "${saved.slug}" for Central ` +
          `package ${input.packageId} (externalPlanId=${input.externalPlanId ?? 'none'})`,
      );
      return saved;
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const raced = await this.plans.findOne({ where: { slug } });
      if (raced) return raced;
      throw err;
    }
  }

  private resolvePackageId(
    pkg: CentralPlatformPackage,
    externalPlanId: string | null,
    packageName: string | null,
  ): string | null {
    const id =
      (typeof pkg.id === 'string' && pkg.id.trim()) ||
      (typeof pkg.packageId === 'string' && pkg.packageId.trim()) ||
      externalPlanId ||
      packageName;
    return id || null;
  }

  private resolveExpiry(
    pkg: CentralPlatformPackage,
    plan: AccessPassPlan,
    now: Date,
  ): Date | null {
    const parsed = this.parseDate(pkg.expiresAt);
    const expiresAt =
      parsed ?? new Date(now.getTime() + plan.durationDays * DAY_MS);

    if (Number.isNaN(expiresAt.getTime())) return null;
    if (expiresAt.getTime() <= now.getTime()) return null;
    return expiresAt;
  }

  private parseDate(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
}
