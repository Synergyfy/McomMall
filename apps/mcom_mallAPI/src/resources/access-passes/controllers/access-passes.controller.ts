import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../../../common/decorators/public.decorator';
import { CAPABILITY_SCHEMA } from '../../../common/capability/capability-schema';
import {
  AccessPassPlansService,
  AccessPassPlanListMode,
} from '../services/access-pass-plans.service';
import { AccessPassEntitlementService } from '../services/access-pass-entitlement.service';
import { AccessPassCodesService } from '../services/access-pass-codes.service';
import { AccessPassPurchaseService } from '../services/access-pass-purchase.service';
import { RedeemAccessPassCodeDto } from '../dto/redeem-access-pass-code.dto';
import { InitiateAccessPassPurchaseDto } from '../dto/initiate-access-pass-purchase.dto';
import { ConfirmAccessPassPurchaseDto } from '../dto/confirm-access-pass-purchase.dto';
import { CentralAccessPassSyncService } from '../central/central-access-pass-sync.service';

import { DashboardPage } from '../../dashboard-access/decorators/dashboard-page.decorator';
@ApiTags('Access Passes')
@Controller('access-passes')
export class AccessPassesController {
  constructor(
    private readonly plansService: AccessPassPlansService,
    private readonly entitlementService: AccessPassEntitlementService,
    private readonly codesService: AccessPassCodesService,
    private readonly purchaseService: AccessPassPurchaseService,
    private readonly centralAccessPassSync: CentralAccessPassSyncService,
  ) {}

  @Public()
  @Get('plans')
  @ApiOperation({
    summary: 'List access-pass plans available in the store',
    description:
      'Returns active, public plans. `mode=purchase` (default) returns buyable ' +
      'plans; `mode=code` returns plans that accept codes; `mode=all` returns ' +
      'every active public plan.',
  })
  @ApiQuery({
    name: 'mode',
    required: false,
    enum: ['purchase', 'code', 'all'],
  })
  listPlans(@Query('mode') mode?: AccessPassPlanListMode) {
    return this.plansService.findPublic(mode ?? 'purchase');
  }

  @Public()
  @Get('schema')
  @ApiOperation({
    summary: 'Quota and feature-flag schema for access-pass editors',
  })
  getSchema() {
    return CAPABILITY_SCHEMA;
  }

  @DashboardPage('account.access-passes')
  @Get('me')
  @ApiOperation({
    summary: 'Current access-pass entitlement for the signed-in user',
    description:
      'Returns the latest-expiring active pass, days remaining, features, ' +
      'quotas and disabled navigation. A plan membership still takes ' +
      'precedence in capability checks; this endpoint only describes the pass.',
  })
  async getMine(@Req() req: Request) {
    const user = req.user as any;
    const userId = user?.id ?? user?.userId;

    // Pull recent Central purchases before reading the local ledger. The sync
    // service caches results for a few minutes, so this is cheap on repeat
    // page loads and still makes a pass bought while signed in appear.
    if (user?.centralUserId) {
      try {
        await this.centralAccessPassSync.reconcileForUser({
          localUserId: userId,
          centralUserId: user.centralUserId,
        });
      } catch {
        // The local ledger remains the fallback for this request.
      }
    }

    return this.entitlementService.getMe(userId);
  }

  @DashboardPage('account.access-passes')
  @Get('codes/mine')
  @ApiOperation({
    summary: 'Unredeemed access-pass codes assigned to the signed-in user',
    description:
      'Lets a buyer find a code later even if they no longer have the email. ' +
      'Only active, unused codes bound to this account are returned.',
  })
  async getMyCodes(@Req() req: Request) {
    const user = req.user as any;
    const codes = await this.codesService.findMine(
      user?.id ?? user?.userId,
      user?.email,
    );
    return { codes };
  }

  @Post('purchase/initiate')
  @ApiOperation({
    summary: 'Start an access-pass purchase',
    description:
      'Free passes are granted immediately without a payment provider. Paid ' +
      'passes return the provider-specific payload (Stripe client secret, ' +
      'PayPal approval URL, or wallet hold id).',
  })
  initiatePurchase(
    @Body() dto: InitiateAccessPassPurchaseDto,
    @Req() req: Request,
  ) {
    const user = req.user as any;
    return this.purchaseService.initiate(dto, user?.id ?? user?.userId);
  }

  @Post('purchase/confirm')
  @ApiOperation({
    summary: 'Confirm an access-pass payment and grant the pass',
    description:
      'Idempotent: repeating the same confirmation returns the existing grant ' +
      'instead of stacking a second one.',
  })
  confirmPurchase(
    @Body() dto: ConfirmAccessPassPurchaseDto,
    @Req() req: Request,
  ) {
    const user = req.user as any;
    return this.purchaseService.confirm(dto, user?.id ?? user?.userId);
  }

  @DashboardPage('account.access-passes')
  @Post('redeem')
  @ApiOperation({
    summary: 'Redeem an access-pass code',
    description:
      'Validates the code, grants or extends the pass, and consumes one use ' +
      'inside a single row-locked transaction.',
  })
  async redeem(@Body() dto: RedeemAccessPassCodeDto, @Req() req: Request) {
    const user = req.user as any;
    return this.codesService.redeem(
      {
        id: user?.id ?? user?.userId,
        email: user?.email,
        firstName: user?.firstName,
      },
      dto.code,
    );
  }
}
