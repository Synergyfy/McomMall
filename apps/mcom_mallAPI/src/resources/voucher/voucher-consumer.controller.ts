import {
  Controller,
  Get,
  Header,
  Post,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { VoucherService } from './voucher.service';
import { RedeemVoucherDto } from './dto/redeem-voucher.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { InitiateVoucherPurchaseDto } from './dto/initiate-voucher-purchase.dto';
import { VerifyVoucherPurchaseDto } from './dto/verify-voucher-purchase.dto';
import { InitiateReloadDto } from './dto/initiate-reload.dto';
import { VerifyReloadDto } from './dto/verify-reload.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { Public } from '../../common/decorators/public.decorator';
import { VoucherProductSearchDto } from './dto/voucher-product-search.dto';
import { PageDto } from '../../common/dto/page.dto';
import { VoucherProduct } from './entities/voucher-product.entity';
import { Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';

@Controller('vouchers')
export class VoucherConsumerController {
  constructor(private readonly voucherService: VoucherService) {}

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

  @Get('my-vouchers')
  @UseGuards(JwtAuthGuard)
  async getMyVouchers(@CurrentUser() user: User) {
    return this.voucherService.findUserVouchers(user.id);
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
