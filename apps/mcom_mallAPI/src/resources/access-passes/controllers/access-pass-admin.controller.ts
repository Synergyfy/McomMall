import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/role.enum';
import { AccessPassPlansService } from '../services/access-pass-plans.service';
import { AccessPassGrantsService } from '../services/access-pass-grants.service';
import { AccessPassCodesService } from '../services/access-pass-codes.service';
import { CreateAccessPassPlanDto } from '../dto/create-access-pass-plan.dto';
import { UpdateAccessPassPlanDto } from '../dto/update-access-pass-plan.dto';
import { AdminGrantAccessPassDto } from '../dto/admin-grant-access-pass.dto';
import { RevokeAccessPassGrantDto } from '../dto/revoke-access-pass-grant.dto';
import { GenerateAccessPassCodesDto } from '../dto/generate-access-pass-codes.dto';
import { UpdateAccessPassCodeDto } from '../dto/update-access-pass-code.dto';
import {
  AccessPassCodeStatus,
  AccessPassGrantStatus,
  AccessPassSource,
} from '../enums/access-pass.enums';

@ApiTags('Access Passes - Admin')
@ApiBearerAuth('JWT-auth')
@Controller('access-passes/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AccessPassAdminController {
  constructor(
    private readonly plansService: AccessPassPlansService,
    private readonly grantsService: AccessPassGrantsService,
    private readonly codesService: AccessPassCodesService,
  ) {}

  // ── Catalogue ─────────────────────────────────────────────────────────────
  @Get('plans')
  @ApiOperation({ summary: 'List all access-pass plans (Admin only)' })
  listPlans() {
    return this.plansService.findAllAdmin();
  }

  @Post('plans')
  @ApiOperation({ summary: 'Create an access-pass plan (Admin only)' })
  createPlan(@Body() dto: CreateAccessPassPlanDto) {
    return this.plansService.create(dto);
  }

  @Get('plans/:id')
  @ApiOperation({ summary: 'Get one access-pass plan (Admin only)' })
  getPlan(@Param('id') id: string) {
    return this.plansService.findOne(id);
  }

  @Patch('plans/:id')
  @ApiOperation({
    summary: 'Update an access-pass plan (Admin only)',
    description:
      'Changes apply to future grants only; existing grants keep their ' +
      'immutable snapshots.',
  })
  updatePlan(
    @Param('id') id: string,
    @Body() dto: UpdateAccessPassPlanDto,
  ) {
    return this.plansService.update(id, dto);
  }

  @Delete('plans/:id')
  @ApiOperation({
    summary: 'Deactivate an access-pass plan (Admin only)',
    description:
      'Deactivation stops new purchases and redemptions. Existing holders ' +
      'keep access until their grant expires.',
  })
  deactivatePlan(@Param('id') id: string) {
    return this.plansService.deactivate(id);
  }

  // ── Codes ─────────────────────────────────────────────────────────────────
  @Get('codes')
  @ApiOperation({ summary: 'List access-pass codes (Admin only)' })
  @ApiQuery({ name: 'planId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: AccessPassCodeStatus })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  listCodes(
    @Query('planId') planId?: string,
    @Query('status') status?: AccessPassCodeStatus,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.codesService.list({
      planId,
      status,
      search,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @Post('codes')
  @ApiOperation({
    summary: 'Generate one or more access-pass codes (Admin only)',
    description:
      'Optionally binds every code to an email and queues delivery through ' +
      'the durable email outbox.',
  })
  generateCodes(
    @Body() dto: GenerateAccessPassCodesDto,
    @Req() req: Request,
  ) {
    return this.codesService.generate(dto, (req.user as any)?.id);
  }

  @Get('codes/:id')
  @ApiOperation({ summary: 'Get one access-pass code (Admin only)' })
  getCode(@Param('id') id: string) {
    return this.codesService.findOne(id);
  }

  @Patch('codes/:id')
  @ApiOperation({ summary: 'Update an access-pass code (Admin only)' })
  updateCode(
    @Param('id') id: string,
    @Body() dto: UpdateAccessPassCodeDto,
  ) {
    return this.codesService.update(id, dto);
  }

  @Post('codes/:id/revoke')
  @ApiOperation({ summary: 'Revoke an access-pass code (Admin only)' })
  revokeCode(
    @Param('id') id: string,
    @Body() dto: RevokeAccessPassGrantDto,
    @Req() req: Request,
  ) {
    return this.codesService.revoke(id, dto.reason, (req.user as any)?.id);
  }

  @Post('codes/:id/resend')
  @ApiOperation({ summary: 'Re-email an access-pass code (Admin only)' })
  resendCode(@Param('id') id: string) {
    return this.codesService.resend(id);
  }

  // ── Grants ────────────────────────────────────────────────────────────────
  @Get('grants')
  @ApiOperation({ summary: 'List access-pass grants (Admin only)' })
  @ApiQuery({ name: 'status', required: false, enum: AccessPassGrantStatus })
  @ApiQuery({ name: 'source', required: false, enum: AccessPassSource })
  @ApiQuery({ name: 'planId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  listGrants(
    @Query('status') status?: AccessPassGrantStatus,
    @Query('source') source?: AccessPassSource,
    @Query('planId') planId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.grantsService.list({
      status,
      source,
      planId,
      search,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @Post('grants')
  @ApiOperation({
    summary: 'Grant an access pass without payment or a code (Admin only)',
  })
  grant(@Body() dto: AdminGrantAccessPassDto, @Req() req: Request) {
    return this.grantsService.adminGrant(dto, (req.user as any)?.id);
  }

  @Post('grants/:id/revoke')
  @ApiOperation({
    summary: 'Revoke an active access-pass grant (Admin only)',
    description:
      'Revocation is immediate. The account is notified through the durable ' +
      'email outbox.',
  })
  revoke(
    @Param('id') id: string,
    @Body() dto: RevokeAccessPassGrantDto,
    @Req() req: Request,
  ) {
    return this.grantsService.revoke(id, dto.reason, (req.user as any)?.id);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Access-pass catalogue/grant counts (Admin only)' })
  stats() {
    return this.grantsService.getStats();
  }
}
