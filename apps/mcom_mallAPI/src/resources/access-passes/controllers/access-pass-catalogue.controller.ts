import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { McomSolutionAuthGuard } from '../../../common/guards/mcom-solution-auth.guard';
import { AccessPassPlansService } from '../services/access-pass-plans.service';

/**
 * Catalogue contract consumed by MCOM Central's access-pass bundle builder.
 *
 * Central stores the returned `id` as the bundle's `externalPlanId`. The `id`
 * is therefore the plan's stable external identifier (`externalPlanId` when
 * set, otherwise the slug) — never the local UUID, so a database reset does not
 * orphan bundles that were already purchased.
 */
@ApiTags('Access Passes - Central Catalogue')
@Public()
@Controller('access-passes')
@UseGuards(McomSolutionAuthGuard)
export class AccessPassCatalogueController {
  constructor(private readonly plansService: AccessPassPlansService) {}

  @Get('catalogue')
  @ApiOperation({
    summary: 'Access-pass catalogue for MCOM Central bundle builders',
    description:
      'Returns active public plans with a stable `id` (`externalPlanId` or ' +
      'slug). Configure this URL as the app accessPassPlansEndpoint in the ' +
      'MCOM Console.',
  })
  async getCatalogue() {
    const plans = await this.plansService.findPublic('all');

    return {
      success: true,
      data: plans.map((plan) => ({
        id: plan.externalPlanId?.trim() || plan.slug,
        externalPlanId: plan.externalPlanId ?? null,
        name: plan.name,
        slug: plan.slug,
        description: plan.description,
        price: plan.price,
        currency: plan.currency,
        durationDays: plan.durationDays,
        features: plan.features ?? [],
        configuration: plan.configuration,
        isActive: plan.isActive,
        purchaseEnabled: plan.purchaseEnabled,
        codeRedemptionEnabled: plan.codeRedemptionEnabled,
      })),
    };
  }
}
