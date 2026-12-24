import { IsEmail, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';

export class LoginDto {
  @ValidateIf((input: LoginDto) => input.email === undefined || input.username !== undefined)
  @Matches(/^[a-zA-Z0-9_]{3,30}$/, { message: 'Enter your username or email.' })
  username?: string;

  @ValidateIf((input: LoginDto) => input.email !== undefined)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}
