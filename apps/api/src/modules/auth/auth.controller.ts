import { Body, Controller, Get, HttpCode, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { CheckUsernameDto } from './dto/check-username.dto.js';
import { DeleteAccountDto } from './dto/delete-account.dto.js';
import { GoogleLoginDto } from './dto/google-login.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import type { AuthRequestUser } from './interfaces/jwt-payload.interface.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Get('username-availability')
  checkUsername(@Query() query: CheckUsernameDto) {
    return this.authService.checkUsername(query.username);
  }

  @HttpCode(200)
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @HttpCode(200)
  @Post('google')
  loginWithGoogle(@Body() dto: GoogleLoginDto) {
    return this.authService.loginWithGoogle(dto);
  }

  @HttpCode(200)
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthRequestUser) {
    return this.authService.me(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('profile')
  updateProfile(@CurrentUser() user: AuthRequestUser, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  @Patch('password')
  changePassword(@CurrentUser() user: AuthRequestUser, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  @Post('delete-account')
  requestAccountDeletion(@CurrentUser() user: AuthRequestUser, @Body() dto: DeleteAccountDto) {
    return this.authService.requestAccountDeletion(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  @Post('cancel-deletion')
  cancelAccountDeletion(@CurrentUser() user: AuthRequestUser) {
    return this.authService.cancelAccountDeletion(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  @Post('extension-token')
  extensionToken(@CurrentUser() user: AuthRequestUser) {
    return this.authService.createExtensionToken(user.id);
  }
}
