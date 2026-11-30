import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { AccessPassPlan } from '../entities/access-pass-plan.entity';
import { AccessPassPlanVisibility } from '../entities/access-pass-plan.entity';
import { CapabilityConfig } from '../../capability/interfaces/capability-config.interface';
import { CreateAccessPassPlanDto } from '../dto/create-access-pass-plan.dto';
import { UpdateAccessPassPlanDto } from '../dto/update-access-pass-plan.dto';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AccessPassPlanListMode = 'purchase' | 'code' | 'all';

function isUniqueViolation(err: any): boolean {
  return err?.code === '23505' || err?.driverError?.code === '23505';
}

/**
 * Drops unknown keys and guarantees the exact shape the capability resolver
 * understands. Validation happens at the DTO boundary; this is the last line
 * of defence before the jsonb snapshot is persisted.
 */
export function normalizeAccessPassConfiguration(
  config: Partial<CapabilityConfig>,
): CapabilityConfig {
  return {
    quotas: { ...(config?.quotas ?? {}) } as CapabilityConfig['quotas'],
    featureFlags: {
      ...(config?.featureFlags ?? {}),
    } as CapabilityConfig['featureFlags'],
    disabledNavIds: Array.isArray(config?.disabledNavIds)
      ? [...config.disabledNavIds]
      : [],
  };
}

@Injectable()
export class AccessPassPlansService {
  private readonly logger = new Logger(AccessPassPlansService.name);

  constructor(
    @InjectRepository(AccessPassPlan)
    private readonly plans: Repository<AccessPassPlan>,
  ) {}

  /** Storefront catalogue. Hidden/snapshot plans never appear here. */
  findPublic(mode: AccessPassPlanListMode = 'purchase') {
    const where: FindOptionsWhere<AccessPassPlan> = {
      isActive: true,
      visibility: AccessPassPlanVisibility.PUBLIC,
    };
    if (mode === 'purchase') {
      where.purchaseEnabled = true;
    } else if (mode === 'code') {
      where.codeRedemptionEnabled = true;
    }
    return this.plans.find({
      where,
      order: { created_at: 'ASC' },
    });
  }

  findAllAdmin() {
    return this.plans.find({ order: { created_at: 'DESC' } });
  }

  async findOne(idOrSlug: string): Promise<AccessPassPlan> {
    const where: FindOptionsWhere<AccessPassPlan>[] = [{ slug: idOrSlug }];
    if (UUID_RE.test(idOrSlug)) {
      where.unshift({ id: idOrSlug });
    }
    const plan = await this.plans.findOne({ where });
    if (!plan) {
      throw new NotFoundException(
        `Access pass plan "${idOrSlug}" was not found`,
      );
    }
    return plan;
  }

  async create(dto: CreateAccessPassPlanDto): Promise<AccessPassPlan> {
    const slug = dto.slug.trim().toLowerCase();
    const existing = await this.plans.findOne({
      where: { slug },
      withDeleted: true,
    });
    if (existing) {
      throw new ConflictException(
        `Access pass plan with slug "${slug}" already exists`,
      );
    }

    const plan = this.plans.create({
      name: dto.name.trim(),
      slug,
      description: dto.description?.trim() ?? null,
      price: Number(dto.price),
      currency: (dto.currency || 'GBP').toUpperCase(),
      durationDays: dto.durationDays,
      features: dto.features ?? [],
      configuration: normalizeAccessPassConfiguration(dto.configuration),
      isActive: dto.isActive ?? true,
      purchaseEnabled: dto.purchaseEnabled ?? true,
      codeRedemptionEnabled: dto.codeRedemptionEnabled ?? true,
      visibility: dto.visibility ?? AccessPassPlanVisibility.PUBLIC,
      isSnapshot: false,
      externalPlanId: dto.externalPlanId?.trim() || null,
      metadata: null,
    });

    try {
      const saved = await this.plans.save(plan);
      this.logger.log(
        `Created access pass plan "${saved.slug}" (${saved.id})`,
      );
      return saved;
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `Access pass plan with slug "${slug}" already exists`,
        );
      }
      throw err;
    }
  }

  async update(
    id: string,
    dto: UpdateAccessPassPlanDto,
  ): Promise<AccessPassPlan> {
    const plan = await this.findOne(id);

    if (dto.slug !== undefined) {
      const slug = dto.slug.trim().toLowerCase();
      if (slug !== plan.slug) {
        const existing = await this.plans.findOne({
          where: { slug },
          withDeleted: true,
        });
        if (existing && existing.id !== plan.id) {
          throw new ConflictException(
            `Access pass plan with slug "${slug}" already exists`,
          );
        }
        plan.slug = slug;
      }
    }
    if (dto.name !== undefined) plan.name = dto.name.trim();
    if (dto.description !== undefined) {
      plan.description = dto.description?.trim() || null;
    }
    if (dto.price !== undefined) plan.price = Number(dto.price);
    if (dto.currency !== undefined) {
      plan.currency = dto.currency.toUpperCase();
    }
    if (dto.durationDays !== undefined) {
      plan.durationDays = dto.durationDays;
    }
    if (dto.features !== undefined) plan.features = dto.features ?? [];
    if (dto.configuration !== undefined) {
      plan.configuration = normalizeAccessPassConfiguration(dto.configuration);
    }
    if (dto.isActive !== undefined) plan.isActive = dto.isActive;
    if (dto.purchaseEnabled !== undefined) {
      plan.purchaseEnabled = dto.purchaseEnabled;
    }
    if (dto.codeRedemptionEnabled !== undefined) {
      plan.codeRedemptionEnabled = dto.codeRedemptionEnabled;
    }
    if (dto.visibility !== undefined) plan.visibility = dto.visibility;
    if (dto.externalPlanId !== undefined) {
      plan.externalPlanId = dto.externalPlanId?.trim() || null;
    }

    try {
      const saved = await this.plans.save(plan);
      this.logger.log(`Updated access pass plan "${saved.slug}"`);
      return saved;
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `Access pass plan with slug "${plan.slug}" already exists`,
        );
      }
      throw err;
    }
  }

  /**
   * DELETE is a deactivation, never a hard delete: existing grants keep their
   * snapshots and must remain auditable.
   */
  async deactivate(id: string): Promise<AccessPassPlan> {
    const plan = await this.findOne(id);
    plan.isActive = false;
    plan.purchaseEnabled = false;
    plan.codeRedemptionEnabled = false;
    const saved = await this.plans.save(plan);
    this.logger.log(`Deactivated access pass plan "${saved.slug}"`);
    return saved;
  }

  assertPurchasable(plan: AccessPassPlan): void {
    if (!plan.isActive || !plan.purchaseEnabled) {
      throw new BadRequestException(
        `Access pass plan "${plan.name}" is not available for purchase`,
      );
    }
  }

  assertCodeRedeemable(plan: AccessPassPlan): void {
    if (!plan.isActive || !plan.codeRedemptionEnabled) {
      throw new BadRequestException(
        `Access pass plan "${plan.name}" is not currently redeemable`,
      );
    }
  }
}
