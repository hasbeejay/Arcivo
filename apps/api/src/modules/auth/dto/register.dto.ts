import { IsInt, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_PATTERN, USERNAME_PATTERN } from '../auth.constants.js';

export class RegisterDto {
  @IsString()
  @Matches(USERNAME_PATTERN, {
    message: 'Use 3–30 letters, numbers or underscores for your username.',
  })
  username!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_MESSAGE })
  password!: string;

  @IsInt({ message: 'Enter your age as a whole number.' })
  @Min(13, { message: 'You must be at least 13 years old to create an account.' })
  @Max(120, { message: 'Enter an age between 13 and 120.' })
  age!: number;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(/\S/, { message: 'Enter your occupation.' })
  occupation!: string;
}
