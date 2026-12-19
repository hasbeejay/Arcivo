import { Transform } from 'class-transformer';
import { IsHexColor, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

const normalizeTagName = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')
    : value;

export class CreateTagDto {
  @Transform(normalizeTagName)
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  name!: string;

  @IsOptional()
  @IsHexColor()
  color?: string;
}

export class UpdateTagDto {
  @IsOptional()
  @Transform(normalizeTagName)
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  name?: string;

  @IsOptional()
  @IsHexColor()
  color?: string;
}
