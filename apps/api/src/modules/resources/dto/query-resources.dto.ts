import { ResourceType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export type ResourceSort = 'newest' | 'oldest' | 'title' | 'relevance';

function toTagList(value: unknown): unknown {
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean);
  }
  if (Array.isArray(value)) {
    return value.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean);
  }
  return value;
}

export class QueryResourcesDto {
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(0)
  @Max(1000000)
  offset?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsUUID()
  folderId?: string;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  favorite?: boolean;

  @IsOptional()
  @IsIn(['newest', 'oldest', 'title', 'relevance'])
  sort?: ResourceSort;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(ResourceType)
  type?: ResourceType;

  /** Comma separated tag names. Every listed tag must be attached to the resource. */
  @IsOptional()
  @Transform(({ value }) => toTagList(value))
  @IsArray()
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  tags?: string[];

  /** Comma separated tag names. At least one listed tag must be attached. */
  @IsOptional()
  @Transform(({ value }) => toTagList(value))
  @IsArray()
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  anyTags?: string[];

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
