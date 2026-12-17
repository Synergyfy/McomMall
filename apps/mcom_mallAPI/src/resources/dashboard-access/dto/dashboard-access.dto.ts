import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Surface, EntityType } from '@mcommall/dashboard-access';

export class AccessChangeDto {
  @IsIn(['customer', 'business'])
  surface: Surface;

  @IsIn(['section', 'page'])
  type: EntityType;

  @IsString()
  @Length(1, 128)
  @Matches(/^[a-z0-9][a-z0-9._-]*$/)
  key: string;

  @IsBoolean()
  enabled: boolean;
}

export class PreviewAccessChangesDto {
  @IsOptional()
  @IsString()
  @Length(1, 64)
  catalogVersion?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => AccessChangeDto)
  changes: AccessChangeDto[];
}

export class ApplyAccessChangesDto {
  @IsInt()
  @Min(0)
  expectedVersion: number;

  @IsString()
  @Length(1, 64)
  catalogVersion: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => AccessChangeDto)
  changes: AccessChangeDto[];
}

export class AuditQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  before?: number;
}

export class PreviewTokenVerifyDto {
  @IsString()
  @Length(20, 4096)
  token: string;
}
