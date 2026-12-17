import {
  Controller,
  Get,
  Req,
  UseGuards,
  Post,
  Body,
  Query,
  Patch,
  Param,
  ParseUUIDPipe,
  UnauthorizedException,
} from '@nestjs/common';
import { UserRole } from '../../common/role.enum';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { OrderService } from './order.service';
import { WalletRefundReconcileService } from './wallet-refund-reconcile.service';
import { RewardRedemptionReconcileService } from './reward-redemption-reconcile.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { QuoteCheckoutDto } from './dto/quote-checkout.dto';
import { CreateOrderPaymentIntentDto } from './dto/create-order-payment-intent.dto';
import { RefundOrderDto } from './dto/refund-order.dto';
import { UpdateOrderTrackingDto } from './dto/update-order-tracking.dto';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiResponse,
} from '@nestjs/swagger';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { Order } from './entities/order.entity';
import { PageDto } from '../../common/dto/page.dto';

import { DashboardPage } from '../dashboard-access/decorators/dashboard-page.decorator';
@ApiTags('Orders')
@ApiBearerAuth()
@Controller('order')
@UseGuards(JwtAuthGuard)
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
    private readonly walletRefundReconcileService: WalletRefundReconcileService,
    private readonly rewardRedemptionReconcileService: RewardRedemptionReconcileService,
  ) {}

  @Post('quote')
  @ApiOperation({
    summary: 'Quote a checkout',
    description:
      'Returns the server-authoritative totals and applied-instrument caps for a cart or direct purchase. No payment is created and no order is written.',
  })
  quote(@Body() quoteCheckoutDto: QuoteCheckoutDto, @Req() req) {
    return this.orderService.quote(req.user.id, quoteCheckoutDto);
  }

  @Post('payment-intent')
  @ApiOperation({
    summary: 'Create a quote-bound checkout payment intent',
    description:
      'Re-prices the checkout server-side, creates the MCOM Pay charge (with payee splits when enabled) and persists the intent so the webhook can finish the order if the browser closes. Card and PayPal only.',
  })
  createPaymentIntent(
    @Body() dto: CreateOrderPaymentIntentDto,
    @Req() req,
  ) {
    return this.orderService.createCheckoutPaymentIntent(req.user.id, dto);
  }

  @Post('payment-intent/:id/complete')
  @ApiOperation({
    summary: 'Complete a quote-bound checkout intent',
    description:
      'Verifies the MCOM Pay charge and creates the order. Used by the PayPal return page and safe to call repeatedly.',
  })
  completePaymentIntent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { orderId?: string },
    @Req() req,
  ) {
    return this.orderService.completeCheckoutPaymentIntent(
      req.user.id,
      id,
      body?.orderId,
    );
  }

  @Post(':id/refund')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Refund a completed order (admin only)',
    description:
      'Refunds the MCOM Pay charge, reverses local seller earnings, restores tracked stock and cancels bundled service bookings. Full refunds only.',
  })
  refundOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundOrderDto,
  ) {
    return this.orderService.refundOrder(id, dto);
  }

  @Post('checkout')
  @ApiOperation({
    summary: 'Checkout process',
    description:
      'Processes cart or direct purchase. Calculates shipping fees for Royal Mail if applicable. Roles: CUSTOMER, OWNER.',
  })
  @ApiResponse({
    status: 201,
    type: Order,
    description: 'The created order object with shipping details.',
  })
  checkout(@Body() createCheckoutDto: CreateCheckoutDto, @Req() req) {
    const userId = req.user.id;
    return this.orderService.checkout(userId, createCheckoutDto);
  }

  @DashboardPage('product.orders')
  @Get()
  @ApiOperation({
    summary: 'Get order history (Paginated)',
    description:
      'Returns orders based on role. If ADMIN, returns all platform orders. If OWNER, returns orders for their products. If CUSTOMER, returns their own purchase history.',
  })
  @ApiResponse({
    status: 200,
    type: PageDto,
    description:
      'Paginated list of orders including tracking and shipping info.',
  })
  getOrders(@Req() req, @Query() pagination: PaginationQueryDto) {
    const user = req.user;
    if (user.role === UserRole.ADMIN) {
      return this.orderService.getOrdersForAdmin(pagination);
    }
    if (user.role === UserRole.OWNER) {
      return this.orderService.getOrdersForOwner(user.id, pagination);
    }
    return this.orderService.getOrdersForCustomer(user.id, pagination);
  }

  @DashboardPage('product.orders')
  @Get('stats')
  @Roles(UserRole.OWNER)
  @ApiOperation({
    summary: 'Get owner sales statistics',
    description: 'Roles: OWNER only.',
  })
  getSalesStats(@Req() req) {
    const userId = req.user.id;
    return this.orderService.getSalesStatsForOwner(userId);
  }

  @DashboardPage('product.orders')
  @Patch(':id/tracking')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Update Royal Mail tracking number / carrier for an order',
    description: 'Roles: OWNER (own orders), ADMIN.',
  })
  updateTracking(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderTrackingDto,
    @Req() req,
  ) {
    return this.orderService.updateOrderTracking(id, dto, {
      id: req.user.id,
      role: req.user.role,
    });
  }

  @Post('reconcile-wallet-refunds')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Trigger reconciliation of pending failed wallet refunds',
    description:
      'Processes pending failed refund records and credits user central wallets. Role: ADMIN.',
  })
  async reconcileRefunds() {
    await this.walletRefundReconcileService.reconcilePending();
    return { success: true, message: 'Reconciliation process completed.' };
  }

  @Get('reconcile-wallet-refunds/process')
  @Public()
  @ApiOperation({
    summary: 'Process pending failed wallet refunds via scheduled cron trigger',
  })
  async processScheduledRefundReconcile(@Query('secret') secret: string) {
    const CRON_SECRET = process.env.CRON_SECRET;
    if (!CRON_SECRET) {
      throw new UnauthorizedException('CRON_SECRET is not configured');
    }
    if (secret !== CRON_SECRET) {
      throw new UnauthorizedException('Invalid secret');
    }
    await this.walletRefundReconcileService.reconcilePending();
    return { success: true, message: 'Reconciliation process completed.' };
  }

  @Post('reconcile-rewards')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Trigger reconciliation of pending reward redemptions',
    description:
      'Retries failed reward commit/release calls and releases stale reservations. Role: ADMIN.',
  })
  async reconcileRewards() {
    await this.rewardRedemptionReconcileService.reconcilePending();
    return { success: true, message: 'Reward reconciliation completed.' };
  }

  @Get('reconcile-rewards/process')
  @Public()
  @ApiOperation({
    summary: 'Process pending reward redemptions via scheduled cron trigger',
  })
  async processScheduledRewardReconcile(@Query('secret') secret: string) {
    const CRON_SECRET = process.env.CRON_SECRET;
    if (!CRON_SECRET) {
      throw new UnauthorizedException('CRON_SECRET is not configured');
    }
    if (secret !== CRON_SECRET) {
      throw new UnauthorizedException('Invalid secret');
    }
    await this.rewardRedemptionReconcileService.reconcilePending();
    return { success: true, message: 'Reward reconciliation completed.' };
  }
}
