import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { UserRole } from '../../../common/role.enum';
import {
  ApplyAccessChangesDto,
  AuditQueryDto,
  PreviewAccessChangesDto,
} from '../dto/dashboard-access.dto';
import {
  DashboardAccessActor,
  DashboardAccessService,
} from '../services/dashboard-access.service';
import { DashboardPreviewTokenService } from '../services/dashboard-preview-token.service';

@ApiTags('admin-dashboard-access')
@ApiBearerAuth()
@Controller('admin/dashboard-access')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminDashboardAccessController {
  constructor(
    private readonly accessService: DashboardAccessService,
    private readonly previewTokens: DashboardPreviewTokenService,
  ) {}

  @Get()
  getSnapshot() {
    return this.accessService.getAdminSnapshot();
  }

  @Post('preview')
  @HttpCode(200)
  preview(@Body() dto: PreviewAccessChangesDto) {
    return this.accessService.previewAccessChanges(dto);
  }

  @Put()
  @HttpCode(200)
  apply(
    @Body() dto: ApplyAccessChangesDto,
    @CurrentUser() user: DashboardAccessActor,
  ) {
    return this.accessService.applyAccessChanges(dto, {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
  }

  @Get('audit')
  getAudit(@Query() query: AuditQueryDto) {
    return this.accessService.getAudit(query.limit, query.before);
  }

  @Post('preview-token')
  @HttpCode(200)
  mintPreviewToken(@CurrentUser() user: DashboardAccessActor) {
    return this.previewTokens.mint({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
  }
}
