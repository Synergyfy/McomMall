import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, ObjectLiteral, Repository } from 'typeorm';
import { Business } from '../listings/entities/listing.entity';
import { PlanVariant } from '../plans/entities/plan-variant.entity';
import { Sector } from '../taxonomy/entities/sector.entity';
import { TaxonomyCategory } from '../taxonomy/entities/taxonomy-category.entity';
import { TaxonomySubcategory } from '../taxonomy/entities/taxonomy-subcategory.entity';
import { PromotionOffer } from './entities/promotion-offer.entity';
import { PromotionOfferBusiness } from './entities/promotion-offer-business.entity';
import { BusinessPromotionOffer } from './entities/business-promotion-offer.entity';
import { CreatePromotionOfferDto } from './dto/create-promotion-offer.dto';
import { UpdatePromotionOfferDto } from './dto/update-promotion-offer.dto';
import { PromotionOfferQueryDto } from './dto/promotion-offer-query.dto';

@Injectable()
export class PromotionOffersAdminService {
  constructor(
    @InjectRepository(PromotionOffer)
    private readonly offersRepository: Repository<PromotionOffer>,
    @InjectRepository(PromotionOfferBusiness)
    private readonly offerBusinessRepository: Repository<PromotionOfferBusiness>,
    @InjectRepository(BusinessPromotionOffer)
    private readonly businessOfferRepository: Repository<BusinessPromotionOffer>,
    @InjectRepository(Business)
    private readonly businessRepository: Repository<Business>,
    @InjectRepository(PlanVariant)
    private readonly planVariantRepository: Repository<PlanVariant>,
    @InjectRepository(Sector)
    private readonly sectorRepository: Repository<Sector>,
    @InjectRepository(TaxonomyCategory)
    private readonly categoryRepository: Repository<TaxonomyCategory>,
    @InjectRepository(TaxonomySubcategory)
    private readonly subcategoryRepository: Repository<TaxonomySubcategory>,
  ) {}

  private toPatch(
    dto: CreatePromotionOfferDto | UpdatePromotionOfferDto,
  ): Record<string, unknown> {
    const patch: Record<string, unknown> = { ...dto };
    delete patch.businessIds;

    if ('startDate' in patch) {
      const value = patch.startDate;
      patch.startDate = value ? new Date(String(value)) : null;
    }
    if ('endDate' in patch) {
      const value = patch.endDate;
      patch.endDate = value ? new Date(String(value)) : null;
    }

    return patch;
  }

  private inputString(value: unknown): string | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = String(value).trim();
    return trimmed.length ? trimmed : null;
  }

  private taxonomyId(row: { id: string; centralId?: string | null }): string {
    return row.centralId || row.id;
  }

  private async findTaxonomyRow<
    T extends ObjectLiteral & {
      id: string;
      name: string;
      centralId?: string | null;
    },
  >(
    repository: Repository<T>,
    idValue: string | null | undefined,
    nameValue: string | null | undefined,
    label: string,
    strictId: boolean,
  ): Promise<T | null> {
    if (idValue) {
      const row = await repository
        .createQueryBuilder('taxonomy')
        .where('taxonomy.centralId = :id OR taxonomy.id = :id', { id: idValue })
        .andWhere('taxonomy."centralId" IS NOT NULL')
        .getOne();
      if (!row && strictId) {
        throw new BadRequestException(
          `${label} "${idValue}" was not found in the MCOM taxonomy.`,
        );
      }
      return row ?? null;
    }

    if (nameValue) {
      return repository
        .createQueryBuilder('taxonomy')
        .where('lower(btrim(taxonomy.name)) = lower(btrim(:name))', {
          name: nameValue,
        })
        .andWhere('taxonomy."centralId" IS NOT NULL')
        .getOne();
    }

    return null;
  }

  /**
   * Stores stable MCOM Central Hub taxonomy IDs on the promotion while keeping
   * the legacy name columns in sync.
   */
  private async resolveTaxonomy(
    patch: Record<string, unknown>,
    existing?: PromotionOffer | null,
  ): Promise<void> {
    const sectorIdInput = this.inputString(patch.sectorId);
    const sectorNameInput = this.inputString(patch.sector);
    if (sectorIdInput === null || sectorNameInput === null) {
      patch.sector = null;
      patch.sectorId = null;
      patch.category = null;
      patch.categoryId = null;
      patch.subCategory = null;
      patch.subCategoryId = null;
      return;
    }

    const sector = await this.findTaxonomyRow(
      this.sectorRepository,
      sectorIdInput ?? existing?.sectorId,
      sectorNameInput ?? existing?.sector,
      'Sector',
      !!sectorIdInput,
    );
    if (sector) {
      patch.sector = sector.name;
      patch.sectorId = this.taxonomyId(sector);
    } else if (sectorNameInput) {
      patch.sector = sectorNameInput;
      patch.sectorId = null;
    }

    const categoryIdInput = this.inputString(patch.categoryId);
    const categoryNameInput = this.inputString(patch.category);
    if (categoryIdInput === null || categoryNameInput === null) {
      patch.category = null;
      patch.categoryId = null;
      patch.subCategory = null;
      patch.subCategoryId = null;
      return;
    }

    const category = await this.findTaxonomyRow(
      this.categoryRepository,
      categoryIdInput ?? existing?.categoryId,
      categoryNameInput ?? existing?.category,
      'Category',
      !!categoryIdInput,
    );
    if (category && sector && category.sectorId !== sector.id) {
      throw new BadRequestException(
        'Category does not belong to the selected sector.',
      );
    }
    if (category) {
      patch.category = category.name;
      patch.categoryId = this.taxonomyId(category);
    } else if (categoryNameInput) {
      patch.category = categoryNameInput;
      patch.categoryId = null;
    }

    const subCategoryIdInput = this.inputString(patch.subCategoryId);
    const subCategoryNameInput = this.inputString(patch.subCategory);
    if (subCategoryIdInput === null || subCategoryNameInput === null) {
      patch.subCategory = null;
      patch.subCategoryId = null;
      return;
    }

    const subcategory = await this.findTaxonomyRow(
      this.subcategoryRepository,
      subCategoryIdInput ?? existing?.subCategoryId,
      subCategoryNameInput ?? existing?.subCategory,
      'Subcategory',
      !!subCategoryIdInput,
    );
    if (subcategory && category && subcategory.categoryId !== category.id) {
      throw new BadRequestException(
        'Subcategory does not belong to the selected category.',
      );
    }
    if (subcategory) {
      patch.subCategory = subcategory.name;
      patch.subCategoryId = this.taxonomyId(subcategory);
    } else if (subCategoryNameInput) {
      patch.subCategory = subCategoryNameInput;
      patch.subCategoryId = null;
    }
  }

  /**
   * Plan-only audiences reference concrete PlanVariant rows from /admin/plans.
   * They gate which businesses can see and add the promotion.
   */
  private async resolveAudience(
    input: {
      visibility?: 'public' | 'plan_only';
      allowedPlanVariantIds?: string[];
    },
    existing?: PromotionOffer | null,
  ): Promise<{
    visibility: 'public' | 'plan_only';
    allowedPlanVariantIds: string[];
  }> {
    const visibility =
      input.visibility ?? existing?.visibility ?? 'public';

    if (visibility === 'public') {
      return { visibility, allowedPlanVariantIds: [] };
    }

    const ids = Array.from(
      new Set(
        input.allowedPlanVariantIds ??
          existing?.allowedPlanVariantIds ??
          [],
      ),
    );
    if (ids.length === 0) {
      throw new BadRequestException(
        'Select at least one plan variant when access is limited to selected plans.',
      );
    }

    const activeCount = await this.planVariantRepository
      .createQueryBuilder('variant')
      .innerJoin('variant.plan', 'plan')
      .where('variant.id IN (:...ids)', { ids })
      .andWhere('variant.isActive = true')
      .andWhere('plan.isActive = true')
      .getCount();

    if (activeCount !== ids.length) {
      throw new BadRequestException(
        'One or more selected plan variants are not available in /admin/plans.',
      );
    }

    return { visibility, allowedPlanVariantIds: ids };
  }

  /** Dates must be chronological and a sale price may never exceed display price. */
  private validatePricingAndDates(payload: {
    startDate?: unknown;
    endDate?: unknown;
    price?: unknown;
    salePrice?: unknown;
  }): void {
    const start = payload.startDate
      ? new Date(String(payload.startDate))
      : null;
    const end = payload.endDate ? new Date(String(payload.endDate)) : null;

    if (start && Number.isNaN(start.getTime())) {
      throw new BadRequestException('Start date is not a valid date.');
    }
    if (end && Number.isNaN(end.getTime())) {
      throw new BadRequestException('End date is not a valid date.');
    }
    if (start && end && start.getTime() > end.getTime()) {
      throw new BadRequestException(
        'Start date cannot be later than the end date.',
      );
    }

    const toNumber = (value: unknown) => {
      if (value === undefined || value === null || value === '') return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : NaN;
    };

    const price = toNumber(payload.price);
    const salePrice = toNumber(payload.salePrice);

    if (price !== null && Number.isNaN(price)) {
      throw new BadRequestException('Display price must be a valid number.');
    }
    if (salePrice !== null && Number.isNaN(salePrice)) {
      throw new BadRequestException('Sale price must be a valid number.');
    }
    if (salePrice !== null) {
      if (price === null) {
        throw new BadRequestException(
          'Display price is required when a sale price is set.',
        );
      }
      if (salePrice >= price) {
        throw new BadRequestException(
          'Sale price must be lower than the display price.',
        );
      }
    }
  }

  async getStats() {
    const [total, active, draft, inactive, imported] = await Promise.all([
      this.offersRepository.count(),
      this.offersRepository.count({ where: { status: 'active' } }),
      this.offersRepository.count({ where: { status: 'draft' } }),
      this.offersRepository.count({ where: { status: 'inactive' } }),
      this.businessOfferRepository.count({ where: { isActive: true } }),
    ]);

    return {
      total,
      active,
      draft,
      inactive,
      imported,
      clicks: 0,
      transactions: 0,
    };
  }

  async findAll(query: PromotionOfferQueryDto) {
    const {
      page = 1,
      limit = 20,
      search,
      offeringType,
      status,
      availability,
      sector,
      sectorId,
      category,
      categoryId,
      subCategoryId,
    } = query;
    const qb = this.offersRepository
      .createQueryBuilder('offer')
      .leftJoinAndSelect('offer.availableBusinesses', 'selection')
      .leftJoinAndSelect('selection.business', 'selectionBusiness')
      .orderBy('offer.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (search) {
      qb.andWhere(
        '(offer.name ILIKE :search OR offer.brand ILIKE :search OR offer.category ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (offeringType) {
      qb.andWhere('offer.offeringType = :offeringType', { offeringType });
    }
    if (status) {
      qb.andWhere('offer.status = :status', { status });
    }
    if (availability) {
      qb.andWhere('offer.availability = :availability', { availability });
    }
    if (sectorId) {
      qb.andWhere('offer.sectorId = :sectorId', { sectorId });
    } else if (sector) {
      qb.andWhere('offer.sector = :sector', { sector });
    }
    if (categoryId) {
      qb.andWhere('offer.categoryId = :categoryId', { categoryId });
    } else if (category) {
      qb.andWhere('offer.category = :category', { category });
    }
    if (subCategoryId) {
      qb.andWhere('offer.subCategoryId = :subCategoryId', { subCategoryId });
    }

    const [offers, total] = await qb.getManyAndCount();

    const importCounts = offers.length
      ? await this.businessOfferRepository
          .createQueryBuilder('bpo')
          .select('bpo.offerId', 'offerId')
          .addSelect('COUNT(*)', 'count')
          .where('bpo.isActive = true')
          .andWhere('bpo.offerId IN (:...ids)', {
            ids: offers.map((offer) => offer.id),
          })
          .groupBy('bpo.offerId')
          .getRawMany<{ offerId: string; count: string }>()
      : [];

    const importMap = new Map(
      importCounts.map((row) => [row.offerId, Number(row.count)]),
    );

    return {
      data: offers.map((offer) => ({
        ...offer,
        selectedBusinesses:
          offer.availableBusinesses?.map((selection) => ({
            id: selection.businessId,
            name: selection.business?.businessName || 'Business',
          })) ?? [],
        importedCount: importMap.get(offer.id) ?? 0,
        availableBusinesses: undefined,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async findOne(id: string) {
    const offer = await this.offersRepository.findOne({
      where: { id },
      relations: ['availableBusinesses', 'availableBusinesses.business'],
    });
    if (!offer) throw new NotFoundException('Promotion not found');

    return {
      ...offer,
      selectedBusinesses:
        offer.availableBusinesses?.map((selection) => ({
          id: selection.businessId,
          name: selection.business?.businessName || 'Business',
        })) ?? [],
      availableBusinesses: undefined,
    };
  }

  async create(dto: CreatePromotionOfferDto, adminId?: string) {
    const patch = this.toPatch(dto);
    await this.resolveTaxonomy(patch);
    const audience = await this.resolveAudience(dto);
    patch.visibility = audience.visibility;
    patch.allowedPlanVariantIds = audience.allowedPlanVariantIds;
    this.validatePricingAndDates(patch);
    const offer = this.offersRepository.create({
      ...(patch as Partial<PromotionOffer>),
      createdById: adminId ?? null,
      availability: dto.availability ?? 'all',
      status: dto.status ?? 'draft',
    });
    const saved = await this.offersRepository.save(offer);

    if ((dto.availability ?? 'all') === 'selected') {
      await this.replaceBusinessSelection(saved.id, dto.businessIds ?? []);
    }

    return this.findOne(saved.id);
  }

  async update(id: string, dto: UpdatePromotionOfferDto) {
    const offer = await this.offersRepository.findOne({ where: { id } });
    if (!offer) throw new NotFoundException('Promotion not found');

    const patch = this.toPatch(dto);
    await this.resolveTaxonomy(patch, offer);
    const audience = await this.resolveAudience(dto, offer);
    patch.visibility = audience.visibility;
    patch.allowedPlanVariantIds = audience.allowedPlanVariantIds;

    const effective = {
      startDate: 'startDate' in patch ? patch.startDate : offer.startDate,
      endDate: 'endDate' in patch ? patch.endDate : offer.endDate,
      price: 'price' in patch ? patch.price : offer.price,
      salePrice: 'salePrice' in patch ? patch.salePrice : offer.salePrice,
    };
    this.validatePricingAndDates(effective);

    Object.assign(offer, patch);
    await this.offersRepository.save(offer);

    if (dto.businessIds !== undefined || dto.availability !== undefined) {
      const availability = dto.availability ?? offer.availability;
      if (availability === 'selected') {
        await this.replaceBusinessSelection(id, dto.businessIds ?? []);
      } else if (dto.availability === 'all') {
        await this.offerBusinessRepository.delete({ offerId: id });
      }
    }

    return this.findOne(id);
  }

  async remove(id: string) {
    const offer = await this.offersRepository.findOne({ where: { id } });
    if (!offer) throw new NotFoundException('Promotion not found');
    await this.offersRepository.softDelete(id);
    return { message: 'Promotion archived.' };
  }

  private async replaceBusinessSelection(
    offerId: string,
    businessIds: string[],
  ) {
    const unique = Array.from(new Set(businessIds.filter(Boolean)));
    await this.offerBusinessRepository.delete({ offerId });

    if (unique.length === 0) return;

    const businesses = await this.businessRepository.find({
      where: { id: In(unique) },
      select: ['id'],
    });
    const validIds = businesses.map((business) => business.id);
    if (validIds.length !== unique.length) {
      throw new BadRequestException(
        'One or more selected businesses could not be found.',
      );
    }

    await this.offerBusinessRepository.save(
      validIds.map((businessId) =>
        this.offerBusinessRepository.create({ offerId, businessId }),
      ),
    );
  }
}
