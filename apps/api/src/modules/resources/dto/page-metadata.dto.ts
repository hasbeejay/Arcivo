import { categories, type Category } from '../../scraper/catalog.js';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class PageMetadataDto {
  @IsOptional()
  @IsIn(Object.keys(categories))
  kind?: Category;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1200)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  thumbnailUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  faviconUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  siteName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  author?: string;
}
