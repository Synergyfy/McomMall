import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, ILike, Repository } from 'typeorm';
import { randomInt } from 'crypto';
import { AccessPassCode } from '../entities/access-pass-code.entity';
import { AccessPassPlan } from '../entities/access-pass-plan.entity';
import { User } from '../../users/entities/user.entity';
import { AccessPassPlansService } from './access-pass-plans.service';
import { AccessPassGrantsService } from './access-pass-grants.service';
import { AccessPassEmailOutboxService } from './access-pass-email-outbox.service';
import {
  AccessPassCodeStatus,
  AccessPassSource,
} from '../enums/access-pass.enums';
import { GenerateAccessPassCodesDto } from '../dto/generate-access-pass-codes.dto';
import { UpdateAccessPassCodeDto } from '../dto/update-access-pass-code.dto';
import { daysRemaining } from '../utils/access-pass-date.util';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_GENERATION_ATTEMPTS = 12;

export interface RedeemAccessPassActor {
  id: string;
  email: string;
  firstName?: string;
}

export interface AccessPassCodeListFilters {
  planId?: string;
  status?: AccessPassCodeStatus;
  search?: string;
  page?: number;
  limit?: number;
}

function isUniqueViolation(err: any): boolean {
  return err?.code === '23505' || err?.driverError?.code === '23505';
}

function randomBlock(length = 4): string {
  let value = '';
  for (let i = 0; i < length; i += 1) {
    value += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return value;
}

@Injectable()
export class AccessPassCodesService {
  private readonly logger = new Logger(AccessPassCodesService.name);

  constructor(
    @InjectRepository(AccessPassCode)
    private readonly codes: Repository<AccessPassCode>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly plansService: AccessPassPlansService,
    private readonly grantsService: AccessPassGrantsService,
    private readonly emailOutbox: AccessPassEmailOutboxService,
    private readonly dataSource: DataSource,
  ) {}

  static generateCode(): string {
    return `MCOM-${randomBlock()}-${randomBlock()}`;
  }

  async generate(dto: GenerateAccessPassCodesDto, adminId?: string | null) {
    const plan = await this.plansService.findOne(dto.planId);
    const count = dto.count ?? 1;
    const maxUses = dto.maxUses ?? 1;
    const assignedEmail = dto.assignedEmail?.trim().toLowerCase() || null;
    const restrictToAssignedUser =
      dto.restrictToAssignedUser ?? Boolean(assignedEmail);
    const shouldSend = dto.sendEmail ?? Boolean(assignedEmail);

    if (shouldSend && !assignedEmail) {
      throw new BadRequestException(
        'An assignedEmail is required to email codes',
      );
    }

    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new BadRequestException('expiresAt is not a valid date');
    }
    if (expiresAt && expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('expiresAt must be in the future');
    }

    const assignedUser = assignedEmail
      ? await this.users.findOne({ where: { email: ILike(assignedEmail) } })
      : null;

    const created: AccessPassCode[] = [];
    for (let i = 0; i < count; i += 1) {
      const code = await this.createOne({
        planId: plan.id,
        maxUses,
        expiresAt,
        assignedEmail,
        assignedUserId: assignedUser?.id ?? null,
        restrictToAssignedUser,
        note: dto.note?.trim() || null,
        createdByAdminId: adminId ?? null,
      });
      created.push(code);
    }

    if (shouldSend && assignedEmail) {
      for (const code of created) {
        await this.emailOutbox.enqueueCodeDelivery({
          code,
          planName: plan.name,
          durationDays: plan.durationDays,
          recipientEmail: assignedEmail,
          recipientName: assignedUser?.firstName,
        });
      }
    }

    this.logger.log(
      `Generated ${created.length} access-pass code(s) for plan ${plan.slug}`,
    );
    return { codes: created, count: created.length };
  }

  private async createOne(input: {
    planId: string;
    maxUses: number;
    expiresAt: Date | null;
    assignedEmail: string | null;
    assignedUserId: string | null;
    restrictToAssignedUser: boolean;
    note: string | null;
    createdByAdminId: string | null;
  }): Promise<AccessPassCode> {
    return this.createOneWithRepository(this.codes, input);
  }

  private async createOneWithRepository(
    repo: Repository<AccessPassCode>,
    input: {
      planId: string;
      maxUses: number;
      expiresAt: Date | null;
      assignedEmail: string | null;
      assignedUserId: string | null;
      restrictToAssignedUser: boolean;
      note: string | null;
      createdByAdminId: string | null;
    },
  ): Promise<AccessPassCode> {
    for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
      const row = repo.create({
        code: AccessPassCodesService.generateCode(),
        planId: input.planId,
        maxUses: input.maxUses,
        timesUsed: 0,
        expiresAt: input.expiresAt,
        assignedEmail: input.assignedEmail,
        assignedUserId: input.assignedUserId,
        restrictToAssignedUser: input.restrictToAssignedUser,
        status: AccessPassCodeStatus.ACTIVE,
        note: input.note,
        createdByAdminId: input.createdByAdminId,
        lastUsedAt: null,
        emailSentAt: null,
        revokedAt: null,
        revokedReason: null,
        revokedByAdminId: null,
      });
      try {
        return await repo.save(row);
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    throw new ConflictException(
      'Could not generate a unique access-pass code; please retry',
    );
  }

  /**
   * Code creation that participates in the caller's checkout transaction.
   * Delivery is queued only after that transaction commits.
   */
  async createForUserWithManager(
    manager: EntityManager,
    input: {
      plan: AccessPassPlan;
      user: { id: string; email: string };
      note?: string | null;
      expiresAt?: Date | null;
    },
  ): Promise<AccessPassCode> {
    const email = input.user.email?.trim().toLowerCase();
    if (!email) {
      throw new BadRequestException(
        'An email address is required to issue a pass code',
      );
    }
    return this.createOneWithRepository(
      manager.getRepository(AccessPassCode),
      {
        planId: input.plan.id,
        maxUses: 1,
        expiresAt: input.expiresAt ?? null,
        assignedEmail: email,
        assignedUserId: input.user.id,
        restrictToAssignedUser: true,
        note: input.note?.trim() || null,
        createdByAdminId: null,
      },
    );
  }

  async queueCodeDelivery(
    code: Pick<AccessPassCode, 'id' | 'code' | 'expiresAt'>,
    plan: AccessPassPlan,
    user: { id: string; email: string; firstName?: string },
  ): Promise<void> {
    await this.emailOutbox.enqueueCodeDelivery({
      code,
      planName: plan.name,
      durationDays: plan.durationDays,
      recipientEmail: user.email,
      recipientName: user.firstName,
    });
  }

  /**
   * Self-service code fulfilment for a purchase made with
   * `fulfilmentMode=code`. The code is bound to the buyer, single-use, and
   * emailed through the outbox; it never creates a grant until redeemed.
   */
  async issueForUser(input: {
    plan: AccessPassPlan;
    user: { id: string; email: string; firstName?: string };
    note?: string | null;
    expiresAt?: Date | null;
  }): Promise<AccessPassCode> {
    const email = input.user.email?.trim().toLowerCase();
    if (!email) {
      throw new BadRequestException(
        'An email address is required to issue a pass code',
      );
    }

    const code = await this.createOne({
      planId: input.plan.id,
      maxUses: 1,
      expiresAt: input.expiresAt ?? null,
      assignedEmail: email,
      assignedUserId: input.user.id,
      restrictToAssignedUser: true,
      note: input.note?.trim() || null,
      createdByAdminId: null,
    });

    await this.emailOutbox.enqueueCodeDelivery({
      code,
      planName: input.plan.name,
      durationDays: input.plan.durationDays,
      recipientEmail: email,
      recipientName: input.user.firstName,
    });

    this.logger.log(
      `Issued self-service access-pass code ${code.id} for plan ${input.plan.slug}`,
    );
    return code;
  }

  /**
   * Unredeemed codes assigned to the signed-in user. Used by the dashboard so
   * a buyer can find a code later instead of relying on their inbox.
   */
  async findMine(userId: string, email?: string | null) {
    const now = new Date();
    const codes = await this.codes
      .createQueryBuilder('code')
      .leftJoinAndSelect('code.plan', 'plan')
      .where('code.status = :status', {
        status: AccessPassCodeStatus.ACTIVE,
      })
      .andWhere('code.timesUsed < code.maxUses')
      .andWhere(
        '(code.assignedUserId = :userId OR lower(code.assignedEmail) = lower(:email))',
        { userId, email: email ?? '' },
      )
      .andWhere('(code.expiresAt IS NULL OR code.expiresAt > :now)', { now })
      .orderBy('code.created_at', 'DESC')
      .getMany();

    return codes.map((code) => ({
      id: code.id,
      code: code.code,
      planId: code.planId,
      planName: code.plan?.name ?? null,
      durationDays: code.plan?.durationDays ?? null,
      expiresAt: code.expiresAt,
      createdAt: code.created_at,
    }));
  }

  async list(filters: AccessPassCodeListFilters = {}) {
    if (
      filters.status &&
      !Object.values(AccessPassCodeStatus).includes(filters.status)
    ) {
      throw new BadRequestException(
        `Unknown access-pass code status "${filters.status}"`,
      );
    }

    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));

    const qb = this.codes
      .createQueryBuilder('code')
      .leftJoinAndSelect('code.plan', 'plan');

    if (filters.planId) {
      qb.andWhere('code.planId = :planId', { planId: filters.planId });
    }
    if (filters.status) {
      qb.andWhere('code.status = :status', { status: filters.status });
    }
    if (filters.search?.trim()) {
      const search = `%${filters.search.trim()}%`;
      qb.andWhere(
        '(code.code ILIKE :search OR code.assignedEmail ILIKE :search)',
        { search },
      );
    }

    const [data, total] = await qb
      .orderBy('code.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }

  async findOne(id: string): Promise<AccessPassCode> {
    const code = await this.codes.findOne({
      where: { id },
      relations: ['plan'],
    });
    if (!code) {
      throw new NotFoundException(`Access pass code "${id}" was not found`);
    }
    return code;
  }

  async update(
    id: string,
    dto: UpdateAccessPassCodeDto,
  ): Promise<AccessPassCode> {
    const code = await this.findOne(id);

    if (dto.note !== undefined) code.note = dto.note?.trim() || null;
    if (dto.restrictToAssignedUser !== undefined) {
      code.restrictToAssignedUser = dto.restrictToAssignedUser;
    }
    if (dto.expiresAt !== undefined) {
      const expiresAt = new Date(dto.expiresAt);
      if (Number.isNaN(expiresAt.getTime())) {
        throw new BadRequestException('expiresAt is not a valid date');
      }
      code.expiresAt = expiresAt;
    }
    if (dto.maxUses !== undefined) {
      if (dto.maxUses < code.timesUsed) {
        throw new BadRequestException(
          `maxUses cannot be lower than the ${code.timesUsed} time(s) already used`,
        );
      }
      code.maxUses = dto.maxUses;
      if (
        code.status === AccessPassCodeStatus.EXHAUSTED &&
        code.timesUsed < code.maxUses
      ) {
        code.status = AccessPassCodeStatus.ACTIVE;
      }
    }

    return this.codes.save(code);
  }

  async revoke(
    id: string,
    reason: string,
    adminId?: string | null,
  ): Promise<AccessPassCode> {
    const code = await this.findOne(id);
    code.status = AccessPassCodeStatus.REVOKED;
    code.revokedAt = new Date();
    code.revokedReason = reason;
    code.revokedByAdminId = adminId ?? null;
    const saved = await this.codes.save(code);
    this.logger.log(`Revoked access-pass code ${saved.id}`);
    return saved;
  }

  async resend(id: string) {
    const code = await this.findOne(id);
    if (!code.assignedEmail) {
      throw new BadRequestException(
        'This code has no assigned email to resend to',
      );
    }
    const plan = code.plan ?? (await this.plansService.findOne(code.planId));
    return this.emailOutbox.enqueueCodeDelivery({
      code,
      planName: plan.name,
      durationDays: plan.durationDays,
      recipientEmail: code.assignedEmail,
      force: true,
    });
  }

  /**
   * Redeem a code in one transaction with a row lock.
   *
   * The lock serialises two simultaneous redemptions of the same code: the
   * second transaction waits, then observes the incremented `timesUsed` and
   * either redeems the next use or fails because the code is exhausted.
   */
  async redeem(
    actor: RedeemAccessPassActor,
    rawCode: string,
  ) {
    const codeValue = rawCode.trim().toUpperCase();

    const result = await this.dataSource.transaction(async (manager) => {
      const now = new Date();
      const codeRepo = manager.getRepository(AccessPassCode);
      const planRepo = manager.getRepository(AccessPassPlan);

      const code = await codeRepo
        .createQueryBuilder('code')
        .setLock('pessimistic_write')
        .where('code.code = :code', { code: codeValue })
        .getOne();

      if (!code) {
        throw new NotFoundException('Access pass code was not found');
      }

      if (code.status === AccessPassCodeStatus.REVOKED) {
        throw new ConflictException('This access pass code has been revoked');
      }
      if (code.status === AccessPassCodeStatus.EXHAUSTED) {
        throw new ConflictException('This access pass code has already been used');
      }
      if (code.status === AccessPassCodeStatus.EXPIRED) {
        throw new GoneException('This access pass code has expired');
      }
      if (code.expiresAt && new Date(code.expiresAt).getTime() <= now.getTime()) {
        throw new GoneException('This access pass code has expired');
      }
      if (code.timesUsed >= code.maxUses) {
        throw new ConflictException('This access pass code has already been used');
      }

      const plan = await planRepo.findOne({ where: { id: code.planId } });
      if (!plan) {
        throw new ConflictException(
          'The plan for this access pass code is no longer available',
        );
      }
      this.plansService.assertCodeRedeemable(plan);

      if (code.restrictToAssignedUser) {
        const emailMatches =
          code.assignedEmail &&
          code.assignedEmail.toLowerCase() === (actor.email ?? '').toLowerCase();
        const userMatches =
          code.assignedUserId && code.assignedUserId === actor.id;
        if (!emailMatches && !userMatches) {
          throw new ForbiddenException(
            'This access pass code is assigned to another account',
          );
        }
      }

      const granted = await this.grantsService.grantPassWithManager(
        manager,
        {
          userId: actor.id,
          plan,
          source: AccessPassSource.CODE,
          codeId: code.id,
          transactionId: `CODE-${code.code}`,
          metadata: { code: code.code },
        },
        now,
      );

      code.timesUsed += 1;
      code.lastUsedAt = now;
      if (code.timesUsed >= code.maxUses) {
        code.status = AccessPassCodeStatus.EXHAUSTED;
      }
      await codeRepo.save(code);

      return {
        grant: granted.grant,
        extended: granted.extended,
        plan,
        code,
      };
    });

    await this.grantsService.clearAccessCaches(actor.id);

    return {
      pass: {
        id: result.grant.id,
        planId: result.grant.planId,
        planName: result.grant.planName,
        source: result.grant.source,
        status: result.grant.status,
        startsAt: result.grant.startsAt,
        expiresAt: result.grant.expiresAt,
        daysRemaining: daysRemaining(result.grant.expiresAt),
        features: result.grant.features ?? [],
        configuration: result.grant.configuration,
      },
      extended: result.extended,
      code: {
        id: result.code.id,
        code: result.code.code,
        remainingUses: Math.max(
          0,
          result.code.maxUses - result.code.timesUsed,
        ),
      },
    };
  }
}
