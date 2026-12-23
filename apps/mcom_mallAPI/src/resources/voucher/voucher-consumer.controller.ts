import {
  Controller,
  Get,
  Header,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { VoucherService } from './voucher.service';
import { RedeemVoucherDto } from './dto/redeem-voucher.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { InitiateVoucherPurchaseDto } from './dto/initiate-voucher-purchase.dto';
import { VerifyVoucherPurchaseDto } from './dto/verify-voucher-purchase.dto';
import { InitiateReloadDto } from './dto/initiate-reload.dto';
import { VerifyReloadDto } from './dto/verify-reload.dto';
import { CreateVoucherShareDto } from './dto/create-voucher-share.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { Public } from '../../common/decorators/public.decorator';
import { VoucherProductSearchDto } from './dto/voucher-product-search.dto';
import { PageDto } from '../../common/dto/page.dto';
import { VoucherProduct } from './entities/voucher-product.entity';
import { ApiOperation } from '@nestjs/swagger';
import { VerifyInstrumentCodeDto } from '../instrument-code-access/dto/verify-instrument-code.dto';
import { RequestInstrumentBalanceDto } from '../instrument-code-access/dto/request-instrument-balance.dto';
import { VerifyInstrumentBalanceDto } from '../instrument-code-access/dto/verify-instrument-balance.dto';
import { EmailQueueService } from '../email/email-queue.service';

@Controller('vouchers')
export class VoucherConsumerController {
  constructor(
    private readonly voucherService: VoucherService,
    private readonly emailQueueService: EmailQueueService,
  ) {}

  @Public()
  @Get('products/business/:businessId')
  findActiveVoucherProductsByBusiness(
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.voucherService.findActiveVoucherProductsByBusiness(businessId);
  }

  @Public()
  @Get('products/public')
  @Header('Cache-Control', 'public, max-age=30, stale-while-revalidate=120')
  findAllPublicVoucherProducts(
    @Query() searchDto: VoucherProductSearchDto,
  ): Promise<PageDto<VoucherProduct>> {
    return this.voucherService.findAllPublicVoucherProducts(searchDto);
  }

  @Post('checkout/balance')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary:
      'Check a voucher balance at checkout; sends an OTP to the owner when the signed-in shopper is not entitled to it',
  })
  async requestCheckoutBalance(
    @Body() dto: RequestInstrumentBalanceDto,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.requestVoucherCheckoutBalance(dto.code, user);
  }

  @Post('checkout/balance/verify')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary:
      'Verify the owner OTP for checking and using a voucher at checkout',
  })
  async verifyCheckoutBalance(
    @Body() dto: VerifyInstrumentBalanceDto,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.verifyVoucherCheckoutBalance(
      dto.code,
      dto.otp,
      user,
    );
  }

  @Get('my-vouchers')
  @UseGuards(JwtAuthGuard)
  async getMyVouchers(@CurrentUser() user: User) {
    return this.voucherService.findUserVouchers(user.id);
  }

  @Get('my-vouchers/:id')
  @UseGuards(JwtAuthGuard)
  async getMyVoucherById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.findMyVoucherById(id, user);
  }

  @Post(':id/reveal-code')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary:
      'Request the full voucher code. Sends an email OTP when verification is required.',
  })
  async revealCode(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.voucherService.requestVoucherCodeReveal(id, user);
  }

  @Post(':id/reveal-code/verify')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Verify the email OTP and return the full voucher code',
  })
  async verifyRevealCode(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyInstrumentCodeDto,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.verifyVoucherCodeReveal(id, user, dto.otp);
  }

  @Get(':id/transactions')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get the spend/redemption log for a voucher' })
  async getVoucherTransactions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.getTransactionsForVoucher(id, user);
  }

  @Get('shared-with-me')
  @UseGuards(JwtAuthGuard)
  async getSharedWithMe(@CurrentUser() user: User) {
    return this.voucherService.findVouchersSharedWithMe(user);
  }

  @Get('shares/incoming')
  @UseGuards(JwtAuthGuard)
  async getIncomingShares(@CurrentUser() user: User) {
    return this.voucherService.findIncomingVoucherShares(user);
  }

  @Post('shares/:shareId/accept')
  @UseGuards(JwtAuthGuard)
  async acceptShare(
    @Param('shareId') shareId: string,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.acceptVoucherShare(shareId, user);
  }

  @Post('shares/:shareId/decline')
  @UseGuards(JwtAuthGuard)
  async declineShare(
    @Param('shareId') shareId: string,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.declineVoucherShare(shareId, user);
  }

  @Get(':id/shares')
  @UseGuards(JwtAuthGuard)
  async listShares(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.voucherService.listVoucherShares(id, user.id);
  }

  @Post(':id/shares')
  @UseGuards(JwtAuthGuard)
  async inviteShare(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateVoucherShareDto,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.inviteVoucherShare(id, dto.email, user.id);
  }

  @Delete(':id/shares/:shareId')
  @UseGuards(JwtAuthGuard)
  async revokeShare(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shareId') shareId: string,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.revokeVoucherShare(id, shareId, user.id);
  }

  @Post('initiate-purchase')
  @UseGuards(JwtAuthGuard)
  async initiatePurchase(
    @CurrentUser() user: User,
    @Body() initiateDto: InitiateVoucherPurchaseDto,
  ) {
    return this.voucherService.initiateVoucherPurchase(initiateDto, user.id);
  }

  @Post('verify-purchase')
  @UseGuards(JwtAuthGuard)
  async verifyPurchase(
    @CurrentUser() user: User,
    @Body() verifyDto: VerifyVoucherPurchaseDto,
  ) {
    return this.voucherService.verifyAndCompletePurchase(verifyDto, user.id);
  }

  @Post('redeem')
  @UseGuards(JwtAuthGuard)
  async redeemVoucher(
    @CurrentUser() user: User,
    @Body() redeemVoucherDto: RedeemVoucherDto,
  ) {
    return this.voucherService.redeemVoucher(redeemVoucherDto, {
      id: user.id,
      role: (user as any).role,
    });
  }

  @Post(':code/initiate-reload')
  @UseGuards(JwtAuthGuard)
  async initiateReload(
    @CurrentUser() user: User,
    @Param('code') code: string,
    @Body() initiateDto: InitiateReloadDto,
  ) {
    return this.voucherService.initiateVoucherReload(
      code,
      initiateDto,
      user.id,
    );
  }

  @Post(':code/verify-reload')
  @UseGuards(JwtAuthGuard)
  async verifyReload(
    @CurrentUser() user: User,
    @Param('code') code: string,
    @Body() verifyDto: VerifyReloadDto,
  ) {
    return this.voucherService.verifyAndCompleteReload(
      code,
      verifyDto,
      user.id,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':code/balance')
  @ApiOperation({
    summary: 'Get the balance of a voucher the signed-in user is entitled to',
  })
  async getVoucherBalance(
    @Param('code') code: string,
    @CurrentUser() user: User,
  ) {
    return this.voucherService.getOwnedVoucherBalance(code, user);
  }

  @Get('delivery/process')
  @Public()
  @ApiOperation({
    summary:
      'Process scheduled voucher deliveries (to be called by a cron job)',
  })
  async processScheduledDeliveries(@Query('secret') secret: string) {
    const CRON_SECRET = process.env.CRON_SECRET;
    if (!CRON_SECRET) {
      throw new UnauthorizedException('CRON_SECRET is not configured');
    }
    if (secret !== CRON_SECRET) {
      throw new UnauthorizedException('Invalid secret');
    }
    const [vouchers, queuedEmails] = await Promise.all([
      this.voucherService.processScheduledDeliveries(),
      this.emailQueueService.processPending(),
    ]);
    return { ...vouchers, queuedEmails };
  }

  @Get(':code')
  @Public()
  @ApiOperation({ summary: 'Get public details of a specific voucher (masked)' })
  async getVoucherDetails(@Param('code') code: string) {
    return this.voucherService.findPublicVoucherByCode(code);
  }

  @Get('products/:id')
  @Public()
  @ApiOperation({
    summary: 'Get details of a specific voucher product publicly',
  })
  async getProductDetails(@Param('id') id: string) {
    return this.voucherService.findProductById(id);
  }
}
