import { IsString, MaxLength, MinLength } from 'class-validator';

export class DeleteAccountDto {
  @IsString()
  @MinLength(1, { message: 'Enter your password to continue.' })
  @MaxLength(72)
  password!: string;
}
