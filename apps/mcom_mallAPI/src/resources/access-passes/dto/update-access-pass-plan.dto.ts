import { PartialType } from '@nestjs/mapped-types';
import { CreateAccessPassPlanDto } from './create-access-pass-plan.dto';

/**
 * Catalogue edits intentionally do not propagate to existing grants. Their
 * snapshots are immutable; a later admin action can opt into propagation.
 */
export class UpdateAccessPassPlanDto extends PartialType(
  CreateAccessPassPlanDto,
) {}
