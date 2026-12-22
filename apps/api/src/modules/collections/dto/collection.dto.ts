import { categories, watchLabels } from '../../scraper/catalog.js';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  Matches,
  ValidateNested,
  IsObject,
  ArrayMaxSize,
  IsArray,
  IsHexColor,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

class RulesDto {
  @IsOptional() @IsUUID() folderId?: string;
  @IsOptional() @IsUUID() tagId?: string;
  @IsOptional() @IsBoolean() liked?: boolean;
  @IsOptional() @IsBoolean() annotated?: boolean;
  @IsOptional()
  @IsIn(Object.keys(watchLabels))
  watchStatus?: string;
  @IsOptional()
  @IsIn(Object.keys(categories))
  kind?: string;
  @IsOptional()
  @IsString()
  @MaxLength(253)
  @Matches(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i)
  domain?: string;
}

export class CreateCollectionDto {
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RulesDto)
  rules?: RulesDto;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsOptional()
  @IsHexColor()
  color?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  icon?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  resourceIds?: string[];
}

export class UpdateCollectionDto {
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RulesDto)
  rules?: RulesDto;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsOptional()
  @IsHexColor()
  color?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  icon?: string;
}

export class AddCollectionItemDto {
  @IsUUID()
  resourceId!: string;
}
