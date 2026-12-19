import { Type } from 'class-transformer';
import { IsOptional, IsUrl, MaxLength, ValidateNested } from 'class-validator';
import { PageMetadataDto } from './page-metadata.dto.js';

export class PreviewResourceDto {
  @IsUrl({ require_protocol: true, require_tld: false, protocols: ['http', 'https'] })
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PageMetadataDto)
  pageMetadata?: PageMetadataDto;
}
