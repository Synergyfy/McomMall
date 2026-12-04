import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/role.enum';
import { AdminSubscriptionQueryDto } from './dto/admin-subscription-query.dto';
import { MembershipAdminService } from './membership-admin.service';

@ApiTags('Membership - Admin')
@ApiBearerAuth('JWT-auth')
@Controller('membership/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class MembershipAdminController {
  constructor(
    private readonly membershipAdminService: MembershipAdminService,
  ) {}

  @Get('subscriptions')
  @ApiOperation({
    summary: 'List plan subscriptions purchased locally from MCOM Mall',
  })
  listSubscriptions(@Query() query: AdminSubscriptionQueryDto) {
    return this.membershipAdminService.listSubscriptions(query);
  }
}
