import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  UnauthorizedException,
  Post,
  Delete,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { GiftCardService } from './gift-card.service';
import { VoucherService } from '../voucher/voucher.service';
import {
  ApiOperation,
  ApiTags,
  ApiParam,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { CheckBalanceResponseDto } from './dto/check-balance-response.dto';
import { CheckBalancePinDto } from './dto/check-balance-pin.dto';
import { InitiatePurchaseDto } from './dto/initiate-purchase.dto';
import { VerifyPurchaseDto } from './dto/verify-purchase.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { CreateGiftCardShareDto } from './dto/create-gift-card-share.dto';
import { InitiateReloadDto } from './dto/initiate-reload.dto';
import { VerifyReloadDto } from './dto/verify-reload.dto';
import { GiftCardTemplateSearchDto } from './dto/gift-card-template-search.dto';
import { PageDto } from '../../common/dto/page.dto';
import { GiftCardTemplate } from './entities/gift-card-template.entity';
import { VerifyInstrumentCodeDto } from '../instrument-code-access/dto/verify-instrument-code.dto';
import { RequestInstrumentBalanceDto } from '../instrument-code-access/dto/request-instrument-balance.dto';
import { VerifyInstrumentBalanceDto } from '../instrument-code-access/dto/verify-instrument-balance.dto';
import { EmailQueueService } from '../email/email-queue.service';

@ApiTags('Gift Cards (Consumer)')
@Controller('gift-cards')
export class GiftCardConsumerController {
  constructor(
    private readonly giftCardService: GiftCardService,
    private readonly voucherService: VoucherService,
    private readonly emailQueueService: EmailQueueService,
  ) {}

  @Public()
  @Get('themes')
  @ApiOperation({ summary: 'Get available email gift card design themes' })
  async getThemes(@Query('category') category?: string) {
    return this.giftCardService.findAllThemes(category);
  }

  @Public()
  @Post('check-balance')
  @ApiOperation({
    summary: 'Check gift card balance with code and optional PIN',
  })
  async checkBalanceWithPin(
    @Body() dto: CheckBalancePinDto,
  ): Promise<CheckBalanceResponseDto> {
    return this.giftCardService.checkBalanceWithPin(dto.code, dto.pin);
  }

  @Post('checkout/balance')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Check a gift card balance at checkout; sends an OTP to the owner when the signed-in shopper is not entitled to it',
  })
  @ApiBody({ type: RequestInstrumentBalanceDto })
  async requestCheckoutBalance(
    @Body() dto: RequestInstrumentBalanceDto,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.requestGiftCardCheckoutBalance(
      dto.code,
      user,
    );
  }

  @Post('checkout/balance/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Verify the owner OTP for checking and using a gift card at checkout',
  })
  @ApiBody({ type: VerifyInstrumentBalanceDto })
  async verifyCheckoutBalance(
    @Body() dto: VerifyInstrumentBalanceDto,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.verifyGiftCardCheckoutBalance(
      dto.code,
      dto.otp,
      user,
    );
  }

  @Post('purchase')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initiate a gift card purchase (Auth Required)' })
  @ApiBody({ type: InitiatePurchaseDto })
  async initiatePurchase(
    @Body() initiatePurchaseDto: InitiatePurchaseDto,
    @Req() req: Request,
  ) {
    const userId = req.user.id;
    return this.giftCardService.initiateGiftCardPurchase(
      initiatePurchaseDto,
      userId,
    );
  }

  @Post('purchase/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Verify and complete a gift card purchase (Auth Required)',
  })
  @ApiBody({ type: VerifyPurchaseDto })
  async verifyPurchase(
    @Body() verifyPurchaseDto: VerifyPurchaseDto,
    @Req() req: Request,
  ) {
    const userId = req.user.id;
    return this.giftCardService.verifyAndCompletePurchase(
      verifyPurchaseDto,
      userId,
    );
  }

  @Post(':code/initiate-reload')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Initiate a gift card reload',
    description:
      'Returns a client secret for Stripe or an order ID for PayPal.',
  })
  initiateReload(
    @Param('code') code: string,
    @Body() initiateDto: InitiateReloadDto,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.initiateGiftCardReload(
      code,
      initiateDto,
      user.id,
    );
  }

  @Post(':code/verify-reload')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Verify and complete a gift card reload after payment',
  })
  verifyReload(
    @Param('code') code: string,
    @Body() verifyDto: VerifyReloadDto,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.verifyAndCompleteReload(
      code,
      verifyDto,
      user.id,
    );
  }

  @Get('my-purchases')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get all gift cards purchased by the authenticated user',
  })
  async getMyPurchasedCards(@Req() req: Request) {
    const userId = req.user.id;
    return this.giftCardService.findMyPurchasedCards(userId);
  }

  @Get('my-purchases/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get one purchased gift card with its sharing access list',
  })
  async getMyPurchaseById(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.findMyPurchaseById(id, user.id);
  }

  @Post(':id/reveal-code')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Request the full gift card code. Sends an email OTP when verification is required.',
  })
  async revealCode(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.requestGiftCardCodeReveal(id, user);
  }

  @Post(':id/reveal-code/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Verify the email OTP and return the full gift card code',
  })
  async verifyRevealCode(
    @Param('id') id: string,
    @Body() dto: VerifyInstrumentCodeDto,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.verifyGiftCardCodeReveal(id, user, dto.otp);
  }

  @Get(':id/transactions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get the spend/redemption log for a gift card',
  })
  async getCardTransactions(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.getTransactionsForCard(id, user);
  }

  @Get('shared-with-me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get gift cards shared with or gifted to the current user',
  })
  async getSharedWithMe(@CurrentUser() user: User) {
    return this.giftCardService.findGiftCardsSharedWithMe(user);
  }

  @Get('shares/incoming')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List pending gift card share invitations for the current user',
  })
  async getIncomingShares(@CurrentUser() user: User) {
    return this.giftCardService.findIncomingGiftCardShares(user);
  }

  @Post('shares/:shareId/accept')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Accept a gift card share invitation',
  })
  async acceptShare(
    @Param('shareId') shareId: string,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.acceptGiftCardShare(shareId, user);
  }

  @Post('shares/:shareId/decline')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Decline a gift card share invitation',
  })
  async declineShare(
    @Param('shareId') shareId: string,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.declineGiftCardShare(shareId, user);
  }

  @Get(':id/shares')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List everyone who can use this gift card',
  })
  async listShares(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.listGiftCardShares(id, user.id);
  }

  @Post(':id/shares')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Invite a friend to share this gift card',
  })
  async inviteShare(
    @Param('id') id: string,
    @Body() dto: CreateGiftCardShareDto,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.inviteGiftCardShare(id, dto.email, user.id);
  }

  @Delete(':id/shares/:shareId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Revoke a friend or recipient access to this gift card',
  })
  async revokeShare(
    @Param('id') id: string,
    @Param('shareId') shareId: string,
    @CurrentUser() user: User,
  ) {
    return this.giftCardService.revokeGiftCardShare(id, shareId, user.id);
  }

  @Public()
  @Get('templates/:id/assets')
  @ApiOperation({
    summary: 'Get the public design assets for an approved gift card template',
  })
  async getPublicTemplateAssets(@Param('id') id: string) {
    return this.giftCardService.findPublicAssetsByTemplateId(id);
  }

  @Public()
  @Get('templates/business/:businessId')
  @ApiOperation({
    summary: 'Get available gift card templates for a business',
  })
  @ApiParam({
    name: 'businessId',
    description: 'The ID of the business',
    type: 'string',
  })
  async getPublicTemplates(@Param('businessId') businessId: string) {
    return this.giftCardService.getPublicTemplates(businessId);
  }

  @Get('templates/public')
  @Public()
  @Header('Cache-Control', 'public, max-age=30, stale-while-revalidate=120')
  @ApiOperation({
    summary: 'Get all public gift card templates with pagination and search',
  })
  async findAllPublicTemplates(
    @Query() searchDto: GiftCardTemplateSearchDto,
  ): Promise<PageDto<GiftCardTemplate>> {
    return this.giftCardService.findAllPublicTemplates(searchDto);
  }

  @Get('balance/:code')
  @Public()
  @ApiOperation({ summary: 'Check the balance of a gift card' })
  @ApiParam({
    name: 'code',
    description: 'The unique 16-character gift card code',
    type: 'string',
  })
  async checkBalance(
    @Param('code') code: string,
  ): Promise<CheckBalanceResponseDto> {
    return this.giftCardService.checkBalance(code);
  }

  @Get(':code/history')
  @Public()
  @ApiOperation({ summary: 'Get the transaction history of a gift card' })
  @ApiParam({
    name: 'code',
    description: 'The unique 16-character gift card code',
    type: 'string',
  })
  async getTransactionHistory(@Param('code') code: string) {
    return this.giftCardService.getTransactionHistory(code);
  }

  @Get('delivery/process')
  @Public()
  @ApiOperation({
    summary:
      'Process scheduled gift card deliveries (to be called by a cron job)',
  })
  async processScheduledDeliveries(@Query('secret') secret: string) {
    // Secret must come from the environment; fail closed if unset so the
    // endpoint can never be triggered with a hardcoded value.
    const CRON_SECRET = process.env.CRON_SECRET;
    if (!CRON_SECRET) {
      throw new UnauthorizedException('CRON_SECRET is not configured');
    }
    if (secret !== CRON_SECRET) {
      throw new UnauthorizedException('Invalid secret');
    }
    const [giftCards, vouchers, queuedEmails] = await Promise.all([
      this.giftCardService.processScheduledDeliveries(),
      this.voucherService.processScheduledDeliveries(),
      this.emailQueueService.processPending(),
    ]);
    return { ...giftCards, vouchers, queuedEmails };
  }

  @Get('details/:code')
  @Public()
  @ApiOperation({ summary: 'Get details of a specific gift card publicly' })
  @ApiParam({
    name: 'code',
    description: 'The unique 16-character gift card code',
    type: 'string',
  })
  async getGiftCardDetails(@Param('code') code: string) {
    return this.giftCardService.findGiftCardDetailsByCode(code);
  }

  @Get('templates/details/:id')
  @Public()
  @ApiOperation({
    summary: 'Get details of a specific gift card template publicly',
  })
  @ApiParam({
    name: 'id',
    description: 'The ID of the gift card template',
    type: 'string',
  })
  async getTemplateDetails(@Param('id') id: string) {
    return this.giftCardService.findTemplateById(id);
  }
}
