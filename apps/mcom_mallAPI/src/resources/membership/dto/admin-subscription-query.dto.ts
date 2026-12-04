import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export const ADMIN_SUBSCRIPTION_STATUSES = [
  'active',
  'expired',
  'cancelled',
  'past_due',
] as const;

export type AdminSubscriptionStatus =
  (typeof ADMIN_SUBSCRIPTION_STATUSES)[number];

export class AdminSubscriptionQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(ADMIN_SUBSCRIPTION_STATUSES)
  status?: AdminSubscriptionStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
