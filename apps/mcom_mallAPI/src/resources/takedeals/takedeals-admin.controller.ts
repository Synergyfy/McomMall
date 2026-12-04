import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/role.enum';
import { User } from '../users/entities/user.entity';
import {
  CreateTakedealsOfferDto,
  RejectTakedealsOfferDto,
  ReviewTakedealsCouponDto,
  ResolveTakedealsLinkDto,
  ReviewTakedealsMerchantDto,
  SyncTakedealsDto,
  UpdateTakedealsOfferDto,
} from './dto/takedeals-offer.dto';
import {
  TakedealsCouponQueryDto,
  TakedealsMerchantQueryDto,
  TakedealsOfferQueryDto,
  TakedealsReportQueryDto,
} from './dto/takedeals-query.dto';
import { TakedealsAdminService } from './takedeals-admin.service';
import { TakedealsSyncService } from './takedeals-sync.service';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/takedeals')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class TakedealsAdminController {
  constructor(
    private readonly adminService: TakedealsAdminService,
    private readonly syncService: TakedealsSyncService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get TakeDeals integration overview' })
  overview() {
    return this.adminService.getOverview();
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get TakeDeals connection settings (no secrets)' })
  settings() {
    return this.adminService.getSettings();
  }

  @Post('sync')
  @ApiOperation({ summary: 'Start a TakeDeals sync in the background' })
  sync(@Body() dto: SyncTakedealsDto) {
    return this.syncService.startSync(dto.type);
  }

  @Get('sync-status')
  @ApiOperation({ summary: 'Get the current TakeDeals sync status' })
  syncStatus() {
    return {
      syncing: this.syncService.syncing,
      type: this.syncService.activeSyncType,
    };
  }

  @Get('sync-runs')
  @ApiOperation({ summary: 'List recent TakeDeals sync runs' })
  syncRuns() {
    return this.adminService.listSyncRuns();
  }

  @Get('merchants')
  @ApiOperation({ summary: 'List imported TakeDeals merchants' })
  merchants(@Query() query: TakedealsMerchantQueryDto) {
    return this.adminService.listMerchants(query);
  }

  @Get('merchants/:id')
  @ApiOperation({ summary: 'Get a TakeDeals merchant' })
  merchant(@Param('id') id: string) {
    return this.adminService.getMerchant(id);
  }

  @Patch('merchants/:id/review')
  @ApiOperation({ summary: 'Review and map a TakeDeals merchant' })
  reviewMerchant(
    @Param('id') id: string,
    @Body() dto: ReviewTakedealsMerchantDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.reviewMerchant(id, dto, user?.id);
  }

  @Get('coupons')
  @ApiOperation({ summary: 'List imported TakeDeals coupons' })
  coupons(@Query() query: TakedealsCouponQueryDto) {
    return this.adminService.listCoupons(query);
  }

  @Get('coupons/:id')
  @ApiOperation({ summary: 'Get a TakeDeals coupon' })
  coupon(@Param('id') id: string) {
    return this.adminService.getCoupon(id);
  }

  @Patch('coupons/:id/review')
  @ApiOperation({ summary: 'Review and publish/unpublish a TakeDeals coupon' })
  reviewCoupon(
    @Param('id') id: string,
    @Body() dto: ReviewTakedealsCouponDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.reviewCoupon(id, dto, user?.id);
  }

  @Get('offers')
  @ApiOperation({ summary: 'List TakeDeals offers' })
  offers(@Query() query: TakedealsOfferQueryDto) {
    return this.adminService.listOffers(query);
  }

  @Post('offers')
  @ApiOperation({ summary: 'Create a TakeDeals offer' })
  createOffer(@Body() dto: CreateTakedealsOfferDto, @CurrentUser() user: User) {
    return this.adminService.createOffer(dto, user?.id);
  }

  @Post('offers/resolve-url')
  @ApiOperation({
    summary: 'Resolve a product URL before creating an affiliate offer',
  })
  resolveUrl(@Body() dto: ResolveTakedealsLinkDto) {
    return this.syncService.resolveUrl(dto);
  }

  @Get('offers/:id/preview')
  @ApiOperation({ summary: 'Preview an offer before it is published' })
  preview(@Param('id') id: string) {
    return this.adminService.getOfferPreview(id);
  }

  @Get('offers/:id')
  @ApiOperation({ summary: 'Get a TakeDeals offer' })
  offer(@Param('id') id: string) {
    return this.adminService.getOffer(id);
  }

  @Patch('offers/:id')
  @ApiOperation({ summary: 'Update a TakeDeals offer presentation' })
  updateOffer(@Param('id') id: string, @Body() dto: UpdateTakedealsOfferDto) {
    return this.adminService.updateOffer(id, dto);
  }

  @Post('offers/:id/resolve')
  @ApiOperation({ summary: 'Resolve the affiliate tracking link for an offer' })
  resolveOffer(@Param('id') id: string) {
    return this.adminService.resolveOffer(id);
  }

  @Patch('offers/:id/approve')
  @ApiOperation({ summary: 'Approve a TakeDeals offer' })
  approveOffer(@Param('id') id: string, @CurrentUser() user: User) {
    return this.adminService.approveOffer(id, user?.id);
  }

  @Patch('offers/:id/reject')
  @ApiOperation({ summary: 'Reject a TakeDeals offer' })
  rejectOffer(
    @Param('id') id: string,
    @Body() dto: RejectTakedealsOfferDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.rejectOffer(id, dto, user?.id);
  }

  @Patch('offers/:id/publish')
  @ApiOperation({ summary: 'Publish an approved TakeDeals offer' })
  publishOffer(@Param('id') id: string, @CurrentUser() user: User) {
    return this.adminService.publishOffer(id, user?.id);
  }

  @Patch('offers/:id/pause')
  @ApiOperation({ summary: 'Pause a TakeDeals offer' })
  pauseOffer(@Param('id') id: string) {
    return this.adminService.pauseOffer(id);
  }

  @Patch('offers/:id/withdraw')
  @ApiOperation({ summary: 'Withdraw a TakeDeals offer' })
  withdrawOffer(@Param('id') id: string) {
    return this.adminService.withdrawOffer(id);
  }

  @Get('reports/summary')
  @ApiOperation({ summary: 'Get MCOM vs TakeDeals performance summary' })
  reportsSummary(@Query() query: TakedealsReportQueryDto) {
    return this.adminService.getReportsSummary(query);
  }

  @Get('reports/mcom-clicks')
  @ApiOperation({ summary: 'List MCOM-recorded outbound clicks' })
  mcomClicks(@Query() query: TakedealsReportQueryDto) {
    return this.adminService.listMcomClicks(query);
  }

  @Get('reports/takedeals-clicks')
  @ApiOperation({ summary: 'List TakeDeals click aggregates' })
  takedealsClicks(@Query() query: TakedealsReportQueryDto) {
    return this.adminService.listTakedealsClicks(query);
  }

  @Get('reports/actions')
  @ApiOperation({ summary: 'List TakeDeals actions' })
  actions(@Query() query: TakedealsReportQueryDto) {
    return this.adminService.listActions(query);
  }

  @Get('reports/products')
  @ApiOperation({ summary: 'Per-offer affiliate performance' })
  productPerformance(@Query() query: TakedealsReportQueryDto) {
    return this.adminService.getProductPerformance(query);
  }

  @Post('reports/sync')
  @ApiOperation({ summary: 'Start a TakeDeals report sync in the background' })
  syncReports() {
    return this.syncService.startSync('reports');
  }
}
