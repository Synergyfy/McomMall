import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/role.enum';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { PromotionOffersAdminService } from './promotion-offers.admin.service';
import { CreatePromotionOfferDto } from './dto/create-promotion-offer.dto';
import { UpdatePromotionOfferDto } from './dto/update-promotion-offer.dto';
import { PromotionOfferQueryDto } from './dto/promotion-offer-query.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/promotional-offers')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class PromotionOffersAdminController {
  constructor(
    private readonly adminService: PromotionOffersAdminService,
  ) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get MCOM promotion statistics' })
  getStats() {
    return this.adminService.getStats();
  }

  @Get()
  @ApiOperation({ summary: 'List MCOM promotions' })
  findAll(@Query() query: PromotionOfferQueryDto) {
    return this.adminService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a MCOM promotion' })
  findOne(@Param('id') id: string) {
    return this.adminService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a MCOM promotion' })
  create(
    @Body() dto: CreatePromotionOfferDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.create(dto, user?.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a MCOM promotion' })
  update(@Param('id') id: string, @Body() dto: UpdatePromotionOfferDto) {
    return this.adminService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Archive a MCOM promotion' })
  remove(@Param('id') id: string) {
    return this.adminService.remove(id);
  }
}
