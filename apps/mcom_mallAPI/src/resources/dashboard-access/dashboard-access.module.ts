import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardAccessControl } from './entities/dashboard-access-control.entity';
import { DashboardAccessStateEntity } from './entities/dashboard-access-state.entity';
import { DashboardAccessAuditLog } from './entities/dashboard-access-audit-log.entity';
import { DashboardAccessService } from './services/dashboard-access.service';
import { DashboardAccessCacheService } from './services/dashboard-access.cache.service';
import { DashboardPreviewTokenService } from './services/dashboard-preview-token.service';
import { DashboardAccessGuard } from './guards/dashboard-access.guard';
import { MemberDashboardAccessController } from './controllers/member-dashboard-access.controller';
import { AdminDashboardAccessController } from './controllers/admin-dashboard-access.controller';
import { PreviewAccessController } from './controllers/preview-access.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DashboardAccessControl,
      DashboardAccessStateEntity,
      DashboardAccessAuditLog,
    ]),
    JwtModule.register({}),
  ],
  controllers: [
    MemberDashboardAccessController,
    AdminDashboardAccessController,
    PreviewAccessController,
  ],
  providers: [
    DashboardAccessCacheService,
    DashboardAccessService,
    DashboardPreviewTokenService,
    DashboardAccessGuard,
  ],
  exports: [DashboardAccessService, DashboardAccessCacheService, DashboardAccessGuard],
})
export class DashboardAccessModule {}
