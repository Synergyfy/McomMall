import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { AccessPassCheckout } from '../entities/access-pass-checkout.entity';
import { AccessPassGrant } from '../entities/access-pass-grant.entity';
import { AccessPassCode } from '../entities/access-pass-code.entity';
import { AccessPassPlan } from '../entities/access-pass-plan.entity';
import { User } from '../../users/entities/user.entity';
import { MembershipService } from '../../membership/membership.service';
import { AccessPassPlansService } from './access-pass-plans.service';
import { AccessPassGrantsService } from './access-pass-grants.service';
import { AccessPassCodesService } from './access-pass-codes.service';
import {
  PaymentOrchestratorService,
  PaymentRail,
} from '../../payments/services/payment-orchestrator.service';
import { McomWalletService } from '../../payments/services/mcom-wallet.service';
import {
  AccessPassCheckoutStatus,
  AccessPassFulfilmentMode,
  AccessPassProvider,
  AccessPassSource,
} from '../enums/access-pass.enums';
import { InitiateAccessPassPurchaseDto } from '../dto/initiate-access-pass-purchase.dto';
import { ConfirmAccessPassPurchaseDto } from '../dto/confirm-access-pass-purchase.dto';

function isUniqueViolation(err: any): boolean {
  return err?.code === '23505' || err?.driverError?.code === '23505';
}

export interface AccessPassCodeView {
  id: string;
  code: string;
  planId: string;
  planName: string | null;
  durationDays: number | null;
  expiresAt: Date | null;
  createdAt: Date;
}

export type AccessPassFulfilmentResult =
  | {
      status: 'granted';
      checkout: AccessPassCheckout;
      grant: AccessPassGrant;
    }
  | {
      status: 'code_issued';
      checkout: AccessPassCheckout;
      code: AccessPassCodeView;
    };

@Injectable()
export class AccessPassPurchaseService {
  private readonly logger = new Logger(AccessPassPurchaseService.name);

  constructor(
    @InjectRepository(AccessPassCheckout)
    private readonly checkouts: Repository<AccessPassCheckout>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly plansService: AccessPassPlansService,
    private readonly grantsService: AccessPassGrantsService,
    private readonly codesService: AccessPassCodesService,
    private readonly membershipService: MembershipService,
    private readonly paymentOrchestrator: PaymentOrchestratorService,
    private readonly walletService: McomWalletService,
    private readonly configService: ConfigService,
  ) {}

  async initiate(dto: InitiateAccessPassPurchaseDto, userId: string) {
    if (dto.provider === AccessPassProvider.FREE) {
      throw new BadRequestException(
        'Free passes do not require a provider; they are granted immediately',
      );
    }

    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const plan = await this.plansService.findOne(dto.planId);
    const fulfilmentMode =
      dto.fulfilmentMode ?? AccessPassFulfilmentMode.IMMEDIATE;
    let baseDate: Date | null = null;

    const idempotencyKey = this.buildIdempotencyKey(
      userId,
      plan.id,
      dto.idempotencyKey,
    );

    let checkout = await this.checkouts.findOne({
      where: { idempotencyKey },
    });

    if (checkout) {
      if (checkout.planId !== plan.id) {
        throw new ConflictException(
          'This idempotency key was already used for a different plan',
        );
      }
      if (checkout.status !== AccessPassCheckoutStatus.PAID) {
        if (Number(checkout.amount) !== Number(plan.price)) {
          throw new ConflictException(
            'The plan price changed after this checkout started; start a new purchase',
          );
        }
        if (
          checkout.provider !== AccessPassProvider.FREE &&
          checkout.provider !== dto.provider
        ) {
          throw new ConflictException(
            'This checkout was started with a different payment method',
          );
        }
      }
      if (
        checkout.fulfilmentMode !== fulfilmentMode &&
        checkout.status !== AccessPassCheckoutStatus.PAID
      ) {
        throw new ConflictException(
          'This idempotency key was already used with a different delivery option',
        );
      }
      if (checkout.status === AccessPassCheckoutStatus.PAID) {
        const existing = await this.existingFulfilment(checkout, plan, user);
        if (existing) return existing;
        // A paid checkout with no grant/code should never happen, but recover
        // rather than charging again.
        return this.fulfilPaidCheckout({
          checkoutId: checkout.id,
          plan,
          user,
          transactionId:
            checkout.chargeId || checkout.providerRef || `PAID-${checkout.id}`,
          chargeId: checkout.chargeId,
          providerRef: checkout.providerRef,
          provider: checkout.provider,
        });
      }
      if (checkout.status === AccessPassCheckoutStatus.EXPIRED) {
        throw new ConflictException(
          'This checkout expired; start a new purchase',
        );
      }
      baseDate = this.readDeferredBaseDate(checkout);
      if (!baseDate && fulfilmentMode === AccessPassFulfilmentMode.AFTER_PLAN) {
        baseDate = await this.resolveDeferredBaseDate(
          userId,
          fulfilmentMode,
        ).catch(() => null);
      }
    }

    // Only new purchases are blocked by deactivation. Returning an existing
    // paid grant above keeps retries idempotent even after the plan changes.
    this.plansService.assertPurchasable(plan);

    // A pass the user already holds cannot be bought again while it is active.
    // Other passes remain available, and the same pass can be bought again
    // after it expires. Code purchases are excluded because they do not
    // activate an entitlement now.
    if (!checkout && fulfilmentMode !== AccessPassFulfilmentMode.CODE) {
      await this.assertPassNotAlreadyActive(userId, plan.id);
    }

    const isFree = Number(plan.price) === 0;
    if (isFree) {
      const freeBase =
        checkout != null
          ? baseDate
          : await this.resolveDeferredBaseDate(userId, fulfilmentMode);
      return this.grantFreePass(
        user,
        plan,
        checkout,
        idempotencyKey,
        fulfilmentMode,
        freeBase,
      );
    }

    if (!checkout) {
      baseDate = await this.resolveDeferredBaseDate(
        userId,
        fulfilmentMode,
      );
      checkout = await this.createCheckout({
        userId,
        planId: plan.id,
        provider: dto.provider,
        amount: Number(plan.price),
        currency: plan.currency,
        idempotencyKey,
        fulfilmentMode,
        baseDate,
      });
    }

    const existingPayload = checkout.metadata?.providerPayload as
      | Record<string, unknown>
      | undefined;
    if (
      existingPayload &&
      checkout.providerRef &&
      checkout.status === AccessPassCheckoutStatus.PENDING
    ) {
      return {
        status: 'pending' as const,
        checkout,
        provider: checkout.provider,
        ...existingPayload,
      };
    }

    const centralUserId = user.centralUserId;
    if (dto.provider === AccessPassProvider.MCOM_WALLET && !centralUserId) {
      throw new BadRequestException(
        'MCOM Wallet is not linked for this account. Please re-authenticate via SSO.',
      );
    }

    const reference = `access-pass-${checkout.id}`;
    const frontendUrl = this.frontendUrl();
    const metadata = {
      reference,
      userId: user.id,
      idempotencyKey: checkout.idempotencyKey,
      description: 'MCOM Mall access pass',
      intent: 'PURCHASE',
      returnUrl: dto.returnUrl || `${frontendUrl}/access-passes?paypal=return`,
      cancelUrl: dto.cancelUrl || `${frontendUrl}/access-passes`,
      localContext: {
        purpose: 'ACCESS_PASS',
        userId: user.id,
        checkoutId: checkout.id,
        planId: plan.id,
      },
    };

    try {
      const initiated = await this.paymentOrchestrator.initiate({
        rail: dto.provider,
        amount: Number(plan.price),
        currency: plan.currency,
        payer: { mallUserId: user.id, centralUserId },
        metadata,
        reference,
        description: 'MCOM Mall access pass',
        idempotencyKey: checkout.idempotencyKey,
        walletIdempotencyKey: this.walletService.buildKey(
          'access-pass-hold',
          checkout.id,
        ),
        walletHoldMetadata: {
          purpose: 'ACCESS_PASS',
          checkoutId: checkout.id,
          userId: user.id,
          planId: plan.id,
          intent: 'PURCHASE',
        },
        intent: 'PURCHASE',
        walletMode: 'hold',
      });

      const providerPayload =
        initiated.rail === 'stripe'
          ? {
              clientSecret: initiated.clientSecret,
              providerRef: initiated.providerRef,
              chargeId: initiated.chargeId,
            }
          : initiated.rail === 'paypal'
            ? {
                orderId: initiated.orderId,
                approvalUrl: initiated.approvalUrl,
                chargeId: initiated.chargeId,
              }
            : {
                holdId: initiated.holdId,
                expiresAt: initiated.expiresAt,
                transactionId: initiated.holdId,
              };

      checkout.providerRef =
        initiated.rail === 'stripe'
          ? initiated.providerRef || initiated.chargeId
          : initiated.rail === 'paypal'
            ? initiated.orderId
            : initiated.holdId;
      checkout.chargeId =
        initiated.rail === 'mcom_wallet' ? initiated.holdId : initiated.chargeId;
      checkout.metadata = {
        ...(checkout.metadata ?? {}),
        providerPayload,
        localContext: metadata.localContext,
        fulfilmentMode,
        deferredBaseDate: baseDate ? baseDate.toISOString() : null,
      };
      await this.checkouts.save(checkout);

      return {
        status: 'pending' as const,
        checkout,
        provider: checkout.provider,
        fulfilmentMode,
        ...providerPayload,
      };
    } catch (err: any) {
      checkout.status = AccessPassCheckoutStatus.FAILED;
      checkout.failureReason = String(err?.message || err).slice(0, 2000);
      await this.checkouts.save(checkout).catch(() => undefined);
      throw err;
    }
  }

  async confirm(
    dto: ConfirmAccessPassPurchaseDto,
    userId: string,
  ): Promise<AccessPassFulfilmentResult> {
    const checkout = await this.findCheckoutForUser(dto, userId);
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    if (checkout.status === AccessPassCheckoutStatus.PAID) {
      const plan = await this.plansService.findOne(checkout.planId);
      const existing = await this.existingFulfilment(checkout, plan, user);
      if (existing) return existing;
    }

    if (checkout.provider === AccessPassProvider.FREE) {
      return this.grantFreePass(user, null, checkout);
    }

    const providerPayload = checkout.metadata?.providerPayload as
      | Record<string, unknown>
      | undefined;
    const reference =
      dto.holdId ||
      dto.providerRef ||
      checkout.providerRef ||
      (providerPayload?.orderId as string) ||
      (providerPayload?.holdId as string);

    if (!reference) {
      throw new BadRequestException(
        'A provider reference is required to confirm this checkout',
      );
    }

    const plan = await this.plansService.findOne(checkout.planId);
    const verification = await this.paymentOrchestrator.confirm({
      rail: this.railFor(checkout.provider),
      reference,
      amount: Number(checkout.amount),
      currency: checkout.currency,
      payer: {
        mallUserId: user.id,
        centralUserId: user.centralUserId,
      },
      purpose: 'ACCESS_PASS',
      holdId: dto.holdId || (providerPayload?.holdId as string) || undefined,
      contextReference: `access-pass-${checkout.id}`,
      intent: 'PURCHASE',
      localContext: {
        purpose: 'ACCESS_PASS',
        userId: user.id,
        checkoutId: checkout.id,
        planId: plan.id,
      },
      idempotencyKey:
        checkout.provider === AccessPassProvider.MCOM_WALLET
          ? this.walletService.buildKey('access-pass-capture', reference)
          : undefined,
      metadata: {
        purpose: 'ACCESS_PASS',
        checkoutId: checkout.id,
        planId: plan.id,
        userId: user.id,
      },
    });

    if (!verification.ok) {
      throw new BadRequestException(
        `Payment verification failed: ${verification.reason || 'unknown reason'}`,
      );
    }

    return this.fulfilPaidCheckout({
      checkoutId: checkout.id,
      plan,
      user,
      transactionId: verification.transactionId || reference,
      chargeId: verification.chargeId,
      providerRef: verification.providerRef,
      provider: checkout.provider,
    });
  }

  /**
   * Webhook backstop. The charge context frozen at initiation identifies the
   * checkout even if the browser closed. Verification is idempotent and the
   * checkout row is locked before granting.
   */
  async fulfilFromWebhook(payload: {
    purpose?: string;
    context?: Record<string, any>;
    chargeId: string;
    method: string;
    providerRef?: string | null;
  }): Promise<void> {
    if (payload?.purpose !== 'ACCESS_PASS') return;
    const context = payload.context ?? {};
    const checkoutId = context.checkoutId as string | undefined;
    const userId = context.userId as string | undefined;
    if (!checkoutId || !userId) {
      this.logger.warn(
        `ACCESS_PASS webhook missing checkout/user context for charge ${payload.chargeId}`,
      );
      return;
    }

    const checkout = await this.checkouts.findOne({
      where: { id: checkoutId },
    });
    if (!checkout) {
      this.logger.warn(
        `ACCESS_PASS webhook could not find checkout ${checkoutId}`,
      );
      return;
    }
    if (checkout.status === AccessPassCheckoutStatus.PAID) return;

    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) {
      this.logger.warn(`ACCESS_PASS webhook could not find user ${userId}`);
      return;
    }

    const providerPayload = checkout.metadata?.providerPayload as
      | Record<string, unknown>
      | undefined;
    const reference =
      payload.providerRef ||
      payload.chargeId ||
      checkout.providerRef ||
      (providerPayload?.orderId as string) ||
      (providerPayload?.holdId as string);

    const plan = await this.plansService.findOne(checkout.planId);
    const verification = await this.paymentOrchestrator.confirm({
      rail: this.railFor(checkout.provider),
      reference,
      amount: Number(checkout.amount),
      currency: checkout.currency,
      payer: {
        mallUserId: user.id,
        centralUserId: user.centralUserId,
      },
      purpose: 'ACCESS_PASS',
      holdId:
        (providerPayload?.holdId as string) ||
        (checkout.provider === AccessPassProvider.MCOM_WALLET
          ? reference
          : undefined),
      contextReference: `access-pass-${checkout.id}`,
      intent: 'PURCHASE',
      localContext: {
        purpose: 'ACCESS_PASS',
        userId: user.id,
        checkoutId: checkout.id,
        planId: plan.id,
      },
      idempotencyKey:
        checkout.provider === AccessPassProvider.MCOM_WALLET
          ? this.walletService.buildKey('access-pass-capture', reference)
          : undefined,
      metadata: {
        purpose: 'ACCESS_PASS',
        checkoutId: checkout.id,
        planId: plan.id,
        userId: user.id,
      },
    });

    if (!verification.ok) {
      throw new Error(
        `ACCESS_PASS webhook verification failed: ${verification.reason}`,
      );
    }

    await this.fulfilPaidCheckout({
      checkoutId: checkout.id,
      plan,
      user,
      transactionId: verification.transactionId || reference,
      chargeId: verification.chargeId,
      providerRef: verification.providerRef,
      provider: checkout.provider,
    });
  }

  private async assertPassNotAlreadyActive(
    userId: string,
    planId: string,
  ): Promise<void> {
    const activeGrants = await this.grantsService.findActiveGrants(userId);
    const active = activeGrants.find((grant) => grant.planId === planId);
    if (!active) return;

    throw new ConflictException(
      `You already have this access pass active until ${new Date(
        active.expiresAt,
      ).toLocaleDateString('en-GB')}. Choose a different pass or wait until it expires.`,
    );
  }

  private async grantFreePass(
    user: User,
    plan: AccessPassPlan | null,
    existingCheckout: AccessPassCheckout | null,
    idempotencyKey?: string,
    fulfilmentMode: AccessPassFulfilmentMode = AccessPassFulfilmentMode.IMMEDIATE,
    baseDate: Date | null = null,
  ): Promise<AccessPassFulfilmentResult> {
    const targetPlan =
      plan ?? (await this.plansService.findOne(existingCheckout.planId));

    const result = await this.dataSource.transaction(async (manager) => {
      const checkoutRepo = manager.getRepository(AccessPassCheckout);
      let checkout = existingCheckout
        ? await checkoutRepo
            .createQueryBuilder('checkout')
            .setLock('pessimistic_write')
            .where('checkout.id = :id', { id: existingCheckout.id })
            .getOne()
        : null;

      if (!checkout) {
        checkout = checkoutRepo.create({
          userId: user.id,
          planId: targetPlan.id,
          provider: AccessPassProvider.FREE,
          status: AccessPassCheckoutStatus.PENDING,
          fulfilmentMode,
          amount: 0,
          currency: targetPlan.currency,
          idempotencyKey:
            idempotencyKey ??
            this.buildIdempotencyKey(user.id, targetPlan.id, undefined),
          chargeId: null,
          providerRef: null,
          grantId: null,
          codeId: null,
          failureReason: null,
          metadata: {
            purpose: 'ACCESS_PASS',
            fulfilmentMode,
            deferredBaseDate: baseDate ? baseDate.toISOString() : null,
          },
        });
        checkout = await checkoutRepo.save(checkout);
      }

      if (checkout.status === AccessPassCheckoutStatus.PAID) {
        if (checkout.codeId) {
          const existingCode = await manager
            .getRepository(AccessPassCode)
            .findOne({ where: { id: checkout.codeId } });
          if (existingCode) {
            return {
              status: 'code_issued' as const,
              checkout,
              code: this.toCodeView(existingCode, targetPlan),
            };
          }
        }
        if (checkout.grantId) {
          const existingGrant = await manager
            .getRepository(AccessPassGrant)
            .findOne({ where: { id: checkout.grantId } });
          if (existingGrant) {
            return {
              status: 'granted' as const,
              checkout,
              grant: existingGrant,
            };
          }
        }
      }

      const effectiveMode =
        checkout.fulfilmentMode ?? fulfilmentMode;
      const storedBase = this.readDeferredBaseDate(checkout) ?? baseDate;

      if (effectiveMode === AccessPassFulfilmentMode.CODE) {
        const code = await this.codesService.createForUserWithManager(manager, {
          plan: targetPlan,
          user: { id: user.id, email: user.email },
          note: `Purchased with checkout ${checkout.id}`,
        });
        checkout.status = AccessPassCheckoutStatus.PAID;
        checkout.codeId = code.id;
        checkout.amount = 0;
        await checkoutRepo.save(checkout);
        return {
          status: 'code_issued' as const,
          checkout,
          code: this.toCodeView(code, targetPlan),
        };
      }

      const granted = await this.grantsService.grantPassWithManager(manager, {
        userId: user.id,
        plan: targetPlan,
        source: AccessPassSource.PURCHASE,
        checkoutId: checkout.id,
        transactionId: `FREE-${checkout.id}`,
        baseDate:
          effectiveMode === AccessPassFulfilmentMode.AFTER_PLAN
            ? storedBase ?? undefined
            : undefined,
        metadata: {
          purpose: 'ACCESS_PASS',
          free: true,
          fulfilmentMode: effectiveMode,
        },
      });

      checkout.status = AccessPassCheckoutStatus.PAID;
      checkout.grantId = granted.grant.id;
      checkout.codeId = null;
      checkout.amount = 0;
      await checkoutRepo.save(checkout);

      return {
        status: 'granted' as const,
        checkout,
        grant: granted.grant,
      };
    });

    if (result.status === 'code_issued') {
      await this.codesService
        .queueCodeDelivery(result.code, targetPlan, user)
        .catch((err) =>
          this.logger.warn(
            `Failed to queue access-pass code email for checkout ${result.checkout.id}: ${err?.message || err}`,
          ),
        );
    }
    await this.grantsService.clearAccessCaches(user.id);
    return result;
  }

  private async fulfilPaidCheckout(input: {
    checkoutId: string;
    plan: AccessPassPlan;
    user: User;
    transactionId: string;
    chargeId: string | null;
    providerRef: string | null;
    provider: AccessPassProvider;
  }): Promise<AccessPassFulfilmentResult> {
    const result = await this.dataSource.transaction(async (manager) => {
      const checkoutRepo = manager.getRepository(AccessPassCheckout);
      const checkout = await checkoutRepo
        .createQueryBuilder('checkout')
        .setLock('pessimistic_write')
        .where('checkout.id = :id', { id: input.checkoutId })
        .getOne();

      if (!checkout) {
        throw new NotFoundException('Access pass checkout was not found');
      }

      if (checkout.status === AccessPassCheckoutStatus.PAID) {
        if (checkout.codeId) {
          const existingCode = await manager
            .getRepository(AccessPassCode)
            .findOne({ where: { id: checkout.codeId } });
          if (existingCode) {
            return {
              status: 'code_issued' as const,
              checkout,
              code: this.toCodeView(existingCode, input.plan),
            };
          }
        }
        if (checkout.grantId) {
          const existingGrant = await manager
            .getRepository(AccessPassGrant)
            .findOne({ where: { id: checkout.grantId } });
          if (existingGrant) {
            return {
              status: 'granted' as const,
              checkout,
              grant: existingGrant,
            };
          }
        }
      }

      const fulfilmentMode =
        checkout.fulfilmentMode ?? AccessPassFulfilmentMode.IMMEDIATE;
      const baseDate = this.readDeferredBaseDate(checkout);

      if (fulfilmentMode === AccessPassFulfilmentMode.CODE) {
        const code = await this.codesService.createForUserWithManager(manager, {
          plan: input.plan,
          user: { id: input.user.id, email: input.user.email },
          note: `Purchased with checkout ${checkout.id}`,
        });
        checkout.status = AccessPassCheckoutStatus.PAID;
        checkout.codeId = code.id;
        checkout.chargeId = input.chargeId ?? checkout.chargeId;
        checkout.providerRef = input.providerRef ?? checkout.providerRef;
        checkout.failureReason = null;
        await checkoutRepo.save(checkout);
        return {
          status: 'code_issued' as const,
          checkout,
          code: this.toCodeView(code, input.plan),
        };
      }

      const granted = await this.grantsService.grantPassWithManager(manager, {
        userId: input.user.id,
        plan: input.plan,
        source: AccessPassSource.PURCHASE,
        checkoutId: checkout.id,
        transactionId: input.transactionId,
        paymentProvider: input.provider,
        baseDate:
          fulfilmentMode === AccessPassFulfilmentMode.AFTER_PLAN
            ? baseDate ?? undefined
            : undefined,
        metadata: {
          purpose: 'ACCESS_PASS',
          fulfilmentMode,
        },
      });

      checkout.status = AccessPassCheckoutStatus.PAID;
      checkout.grantId = granted.grant.id;
      checkout.codeId = null;
      checkout.chargeId = input.chargeId ?? checkout.chargeId;
      checkout.providerRef = input.providerRef ?? checkout.providerRef;
      checkout.failureReason = null;
      await checkoutRepo.save(checkout);

      return {
        status: 'granted' as const,
        checkout,
        grant: granted.grant,
      };
    });

    if (result.status === 'code_issued') {
      await this.codesService
        .queueCodeDelivery(result.code, input.plan, input.user)
        .catch((err) =>
          this.logger.warn(
            `Failed to queue access-pass code email for checkout ${result.checkout.id}: ${err?.message || err}`,
          ),
        );
    }
    await this.grantsService.clearAccessCaches(input.user.id);
    return result;
  }

  private async existingFulfilment(
    checkout: AccessPassCheckout,
    plan: AccessPassPlan,
    user: User,
  ): Promise<AccessPassFulfilmentResult | null> {
    if (checkout.codeId) {
      const code = await this.codesService.findOne(checkout.codeId);
      return {
        status: 'code_issued',
        checkout,
        code: this.toCodeView(code, code.plan ?? plan),
      };
    }
    if (checkout.grantId) {
      const grant = await this.grantsService.resolveGrantById(checkout.grantId);
      if (grant) {
        return { status: 'granted', checkout, grant };
      }
    }
    return null;
  }

  private async resolveDeferredBaseDate(
    userId: string,
    fulfilmentMode: AccessPassFulfilmentMode,
  ): Promise<Date | null> {
    if (fulfilmentMode !== AccessPassFulfilmentMode.AFTER_PLAN) return null;

    const effective =
      await this.membershipService.resolveEffectiveMembership(userId);
    const expiresAt = effective?.membership?.expiresAt;
    if (!expiresAt) {
      throw new BadRequestException(
        'An active plan is required to activate a pass after your plan ends',
      );
    }
    const date = new Date(expiresAt);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Your plan expiry could not be resolved');
    }
    return date;
  }

  private readDeferredBaseDate(
    checkout: AccessPassCheckout,
  ): Date | null {
    const raw = checkout.metadata?.deferredBaseDate;
    if (!raw) return null;
    const date = new Date(String(raw));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private toCodeView(
    code: AccessPassCode,
    plan?: AccessPassPlan | null,
  ): AccessPassCodeView {
    return {
      id: code.id,
      code: code.code,
      planId: code.planId,
      planName: plan?.name ?? code.plan?.name ?? null,
      durationDays: plan?.durationDays ?? code.plan?.durationDays ?? null,
      expiresAt: code.expiresAt,
      createdAt: code.created_at,
    };
  }

  private async createCheckout(input: {
    userId: string;
    planId: string;
    provider: AccessPassProvider;
    amount: number;
    currency: string;
    idempotencyKey: string;
    fulfilmentMode: AccessPassFulfilmentMode;
    baseDate: Date | null;
  }): Promise<AccessPassCheckout> {
    const { baseDate, ...checkoutInput } = input;
    const checkout = this.checkouts.create({
      ...checkoutInput,
      status: AccessPassCheckoutStatus.PENDING,
      chargeId: null,
      providerRef: null,
      grantId: null,
      codeId: null,
      failureReason: null,
      metadata: {
        purpose: 'ACCESS_PASS',
        fulfilmentMode: input.fulfilmentMode,
        deferredBaseDate: baseDate ? baseDate.toISOString() : null,
      },
    });
    try {
      return await this.checkouts.save(checkout);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const existing = await this.checkouts.findOne({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) return existing;
      throw err;
    }
  }

  private async findCheckoutForUser(
    dto: ConfirmAccessPassPurchaseDto,
    userId: string,
  ): Promise<AccessPassCheckout> {
    const where = dto.checkoutId
      ? { id: dto.checkoutId }
      : {
          idempotencyKey: this.buildIdempotencyKey(
            userId,
            null,
            dto.idempotencyKey,
          ),
        };
    const checkout = await this.checkouts.findOne({ where });
    if (!checkout || checkout.userId !== userId) {
      throw new NotFoundException('Access pass checkout was not found');
    }
    return checkout;
  }

  private railFor(provider: AccessPassProvider): PaymentRail {
    if (provider === AccessPassProvider.FREE) {
      throw new BadRequestException(
        'Free passes do not use a payment rail',
      );
    }
    return provider as PaymentRail;
  }

  private buildIdempotencyKey(
    userId: string,
    planId: string | null,
    clientKey?: string | null,
  ): string {
    if (clientKey?.trim()) {
      return `access-pass:${userId}:${clientKey.trim()}`;
    }
    return `access-pass:${userId}:${planId ?? 'checkout'}:${randomUUID()}`;
  }

  private frontendUrl(): string {
    return (
      this.configService.get<string>('MALL_FRONTEND_URL') ||
      this.configService.get<string>('FRONTEND_URL') ||
      'http://localhost:3003'
    ).replace(/\/$/, '');
  }
}
