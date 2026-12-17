import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { UserRole } from '../../../common/role.enum';
import { DashboardAccessService } from '../services/dashboard-access.service';

@ApiTags('dashboard-access')
@ApiBearerAuth()
@Controller('dashboard-access')
@UseGuards(RolesGuard)
export class MemberDashboardAccessController {
  constructor(private readonly accessService: DashboardAccessService) {}

  @Get('me')
  @Roles(UserRole.CUSTOMER, UserRole.OWNER)
  getMyAccess(@CurrentUser() user: { role?: string }) {
    return this.accessService.getMemberSnapshot(user?.role);
  }
}
