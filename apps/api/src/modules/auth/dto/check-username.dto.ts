import { IsString, MaxLength } from 'class-validator';

export class CheckUsernameDto {
  @IsString()
  @MaxLength(60)
  username!: string;
}
