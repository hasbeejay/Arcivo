import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateProfileDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MinLength(3)
  @MaxLength(30)
  @Matches(/^[a-zA-Z0-9_]+$/)
  username?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3_000_000)
  avatarUrl?: string | null;

  @IsOptional()
  @IsInt({ message: 'Enter your age as a whole number.' })
  @Min(13, { message: 'Enter an age between 13 and 120.' })
  @Max(120, { message: 'Enter an age between 13 and 120.' })
  age?: number | null;

  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Occupation must be at least 2 characters.' })
  @MaxLength(80)
  @Matches(/\S/, { message: 'Enter a valid occupation.' })
  occupation?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  bio?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  location?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^https?:\/\/[^\s]+$/i, {
    message: 'Website must start with http:// or https://.',
  })
  website?: string | null;
}
