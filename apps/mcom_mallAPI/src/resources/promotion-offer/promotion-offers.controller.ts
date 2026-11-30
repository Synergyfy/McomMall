import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { PromotionOffersService } from './promotion-offers.service';
import { PublicPromotionOfferQueryDto } from './dto/promotion-offer-query.dto';

@ApiTags('Promotional Offers')
@Controller('promotional-offers')
export class PromotionOffersController {
  constructor(
    private readonly promotionOffersService: PromotionOffersService,
  ) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'List live MCOM promotions' })
  getPublicOffers(@Query() query: PublicPromotionOfferQueryDto) {
    return this.promotionOffersService.getPublicOffers(query);
  }

  @Public()
  @Get('public/:id')
  @ApiOperation({ summary: 'Get a live MCOM promotion' })
  getPublicOffer(@Param('id') id: string) {
    return this.promotionOffersService.getPublicOffer(id);
  }

  @Public()
  @Get('click/:id')
  @ApiOperation({
    summary: 'Redirect to the external page where the offer is purchased',
  })
  async click(
    @Param('id') id: string,
    @Req() _req: Request,
    @Res() res: Response,
  ) {
    const result = await this.promotionOffersService.recordClick(id);
    return res.redirect(302, result.url);
  }

  @UseGuards(JwtAuthGuard)
  @Get('catalog')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List promotions available to the current business',
  })
  getCatalogue(
    @CurrentUser() user: User,
    @Query('offeringType') offeringType?: 'product' | 'service' | 'offer',
  ) {
    return this.promotionOffersService.getBusinessCatalogue(
      user.id,
      offeringType,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/import')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a promotion to my storefront' })
  importOffer(@CurrentUser() user: User, @Param('id') id: string) {
    return this.promotionOffersService.importOffer(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id/import')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove a promotion from my storefront' })
  removeOffer(@CurrentUser() user: User, @Param('id') id: string) {
    return this.promotionOffersService.removeImport(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('performance')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get my promotion summary' })
  getPerformance(@CurrentUser() user: User) {
    return this.promotionOffersService.getBusinessPerformance(user.id);
  }
}
