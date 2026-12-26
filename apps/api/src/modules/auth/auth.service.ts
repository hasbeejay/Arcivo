import {
  BadRequestException,
  ConflictException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { DEFAULT_FOLDERS } from '../../common/default-folders.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  generatedEmail,
  USERNAME_PATTERN,
} from './auth.constants.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { DeleteAccountDto } from './dto/delete-account.dto.js';
import type { GoogleLoginDto } from './dto/google-login.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { UpdateProfileDto } from './dto/update-profile.dto.js';
import type { JwtPayload } from './interfaces/jwt-payload.interface.js';

const BCRYPT_ROUNDS = 10;
const ACCOUNT_DELETION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const ACCOUNT_PURGE_INTERVAL_MS = 15 * 60 * 1000;

export interface PublicUser {
  id: string;
  email: string | null;
  fullName: string;
  username: string | null;
  avatarUrl: string | null;
  age: number | null;
  occupation: string | null;
  bio: string | null;
  location: string | null;
  website: string | null;
  deletionScheduledFor: Date | null;
  emailVerified: boolean;
  createdAt: Date;
}

export interface UsernameAvailability {
  username: string;
  valid: boolean;
  available: boolean;
  email: string | null;
  suggestions: string[];
}

export interface AuthResponse {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  isNewUser: boolean;
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService implements OnModuleInit, OnModuleDestroy {
  private googleClientInstance?: OAuth2Client;
  private purgeTimer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    void this.purgeExpiredAccounts().catch(() => undefined);
    this.purgeTimer = setInterval(() => {
      void this.purgeExpiredAccounts().catch(() => undefined);
    }, ACCOUNT_PURGE_INTERVAL_MS);
    this.purgeTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.purgeTimer) clearInterval(this.purgeTimer);
  }

  private async purgeExpiredAccounts(): Promise<void> {
    await this.prisma.user.deleteMany({
      where: { deletionScheduledFor: { lte: new Date() } },
    });
  }

  async register(dto: RegisterDto): Promise<AuthResponse> {
    await this.purgeExpiredAccounts();
    const username = dto.username.trim().toLowerCase();
    const email = generatedEmail(username);
    const occupation = dto.occupation.trim();
    if (occupation.length < 2) {
      throw new BadRequestException('Occupation must be at least 2 characters.');
    }
    if (Buffer.byteLength(dto.password, 'utf8') > 72) {
      throw new BadRequestException('Use a password of at most 72 UTF-8 bytes.');
    }

    try {
      const user = await this.prisma.user.create({
        data: {
          username,
          email,
          passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
          fullName: dto.username.trim(),
          age: dto.age,
          occupation,
          folders: { create: DEFAULT_FOLDERS.map((folder) => ({ ...folder })) },
        },
      });

      const tokens = await this.issueTokens(user);
      return { user: this.toPublicUser(user), ...tokens, isNewUser: true };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('That username is taken. Try another one.');
      }
      throw error;
    }
  }

  async checkUsername(rawUsername: string): Promise<UsernameAvailability> {
    await this.purgeExpiredAccounts();
    const username = rawUsername.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(username)) {
      return { username, valid: false, available: false, email: null, suggestions: [] };
    }

    const email = generatedEmail(username);
    const [byUsername, byEmail] = await Promise.all([
      this.prisma.user.findUnique({ where: { username }, select: { id: true } }),
      this.prisma.user.findUnique({ where: { email }, select: { id: true } }),
    ]);

    if (!byUsername && !byEmail) {
      return { username, valid: true, available: true, email, suggestions: [] };
    }

    return {
      username,
      valid: true,
      available: false,
      email,
      suggestions: await this.suggestUsernames(username),
    };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    await this.purgeExpiredAccounts();
    if (dto.username && dto.email) throw new BadRequestException('Use one sign-in identifier.');
    let user = await this.prisma.user.findUnique({
      where: dto.username ? { username: dto.username.toLowerCase() } : { email: dto.email!.trim().toLowerCase() },
    });
    if (!user?.passwordHash) {
      throw new UnauthorizedException('Incorrect username or password.');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Incorrect username or password.');
    }

    const tokens = await this.issueTokens(user);
    return { user: this.toPublicUser(user), ...tokens, isNewUser: false };
  }

  async loginWithGoogle(dto: GoogleLoginDto): Promise<AuthResponse> {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    if (!clientId) {
      throw new ServiceUnavailableException(
        'Google sign-in is not configured on this server. Set GOOGLE_CLIENT_ID in apps/api/.env.',
      );
    }

    let ticket;
    try {
      ticket = await this.googleClient(clientId).verifyIdToken({
        idToken: dto.credential,
        audience: clientId,
      });
    } catch {
      throw new UnauthorizedException('Google sign-in failed. Please try again.');
    }

    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) {
      throw new UnauthorizedException('Google sign-in did not return an email address.');
    }
    if (payload.email_verified !== true) {
      throw new UnauthorizedException('Your Google email address is not verified.');
    }

    await this.purgeExpiredAccounts();
    const email = payload.email.toLowerCase();
    let user = await this.prisma.user.findFirst({
      where: { OR: [{ googleId: payload.sub }, { email }] },
    });
    let isNewUser = false;

    if (user) {
      if (user.googleId && user.googleId !== payload.sub) {
        throw new ConflictException('This email is already linked to a different Google account.');
      }
      if (!user.googleId) {
        if (!email.endsWith('@gmail.com') && !payload.hd) {
          throw new ConflictException('Please sign in with your existing password.');
        }
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: {
            googleId: payload.sub,
            emailVerified: true,
            avatarUrl: user.avatarUrl ?? payload.picture ?? null,
          },
        });
      }
    } else {
      isNewUser = true;
      user = await this.prisma.user.create({
        data: {
          email,
          googleId: payload.sub,
          emailVerified: true,
          fullName: payload.name?.trim() || email.split('@')[0],
          avatarUrl: payload.picture ?? null,
          folders: { create: DEFAULT_FOLDERS.map((folder) => ({ ...folder })) },
        },
      });
    }

    const tokens = await this.issueTokens(user);
    return { user: this.toPublicUser(user), ...tokens, isNewUser };
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    let payload: JwtPayload;

    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.refreshSecret(),
      });
    } catch {
      throw new UnauthorizedException('Your session has expired. Please sign in again.');
    }

    if (payload.type !== 'refresh' || !payload.sub) {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    await this.purgeExpiredAccounts();
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw new UnauthorizedException('This account no longer exists.');
    }

    const tokens = await this.issueTokens(user);
    return { user: this.toPublicUser(user), ...tokens, isNewUser: false };
  }

  async me(userId: string): Promise<PublicUser> {
    await this.purgeExpiredAccounts();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('This account no longer exists.');
    }
    return this.toPublicUser(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<PublicUser> {
    await this.purgeExpiredAccounts();
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new UnauthorizedException('This account no longer exists.');
    }

    const avatarUrl =
      dto.avatarUrl === undefined
        ? undefined
        : dto.avatarUrl === null || dto.avatarUrl.trim() === ''
          ? null
          : dto.avatarUrl.trim();

    if (avatarUrl && !/^(https?:\/\/|data:image\/)/i.test(avatarUrl)) {
      throw new BadRequestException('Avatar must be an image URL or an uploaded image.');
    }

    let user: User;
    const cleanOptional = (value: string | null | undefined) => {
      if (value === undefined) return undefined;
      const trimmed = value?.trim() ?? '';
      return trimmed === '' ? null : trimmed;
    };
    const age = dto.age;
    let occupation: string | null | undefined;
    if (dto.occupation !== undefined) {
      occupation = cleanOptional(dto.occupation);
      if (occupation !== null && occupation !== undefined && occupation.length < 2) {
        throw new BadRequestException('Occupation must be at least 2 characters.');
      }
    }
    const website = cleanOptional(dto.website);
    if (website && !/^https?:\/\/[^\s]+$/i.test(website)) {
      throw new BadRequestException('Website must start with http:// or https://.');
    }

    const nextUsername = dto.username?.trim().toLowerCase();
    const usernameChanged = nextUsername !== undefined && nextUsername !== existing.username;
    const keepsGeneratedEmail =
      existing.username !== null && existing.email === generatedEmail(existing.username);

    try {
      user = await this.prisma.user.update({
        where: { id: userId },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
          ...(nextUsername !== undefined ? { username: nextUsername } : {}),
          ...(usernameChanged && keepsGeneratedEmail && nextUsername
            ? { email: generatedEmail(nextUsername) }
            : {}),
          ...(avatarUrl !== undefined ? { avatarUrl } : {}),
          ...(age !== undefined ? { age } : {}),
          ...(occupation !== undefined ? { occupation } : {}),
          ...(dto.bio !== undefined ? { bio: cleanOptional(dto.bio) } : {}),
          ...(dto.location !== undefined ? { location: cleanOptional(dto.location) } : {}),
          ...(website !== undefined ? { website } : {}),
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('That username is already in use.');
      }
      throw error;
    }

    return this.toPublicUser(user);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    if (Buffer.byteLength(dto.newPassword, 'utf8') > 72) {
      throw new BadRequestException('Use a password of at most 72 UTF-8 bytes.');
    }
    await this.purgeExpiredAccounts();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('This account no longer exists.');
    }

    if (user.passwordHash) {
      const matches = dto.currentPassword
        ? await bcrypt.compare(dto.currentPassword, user.passwordHash)
        : false;
      if (!matches) {
        throw new UnauthorizedException('Current password is incorrect.');
      }
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS) },
    });

    return { updated: true };
  }

  async requestAccountDeletion(userId: string, dto: DeleteAccountDto): Promise<PublicUser> {
    await this.purgeExpiredAccounts();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('This account no longer exists.');
    }
    if (!user.passwordHash) {
      throw new BadRequestException('Set a password before scheduling account deletion.');
    }

    const matches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException('Incorrect password.');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { deletionScheduledFor: new Date(Date.now() + ACCOUNT_DELETION_WINDOW_MS) },
    });
    return this.toPublicUser(updated);
  }

  async cancelAccountDeletion(userId: string): Promise<PublicUser> {
    await this.purgeExpiredAccounts();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('This account no longer exists.');
    }
    if (!user.deletionScheduledFor) return this.toPublicUser(user);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { deletionScheduledFor: null },
    });
    return this.toPublicUser(updated);
  }

  async createExtensionToken(userId: string): Promise<{ token: string; expiresIn: string; user: PublicUser }> {
    await this.purgeExpiredAccounts();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('This account no longer exists.');
    }

    const expiresIn = this.config.get<string>('EXTENSION_TOKEN_EXPIRES_IN') ?? '90d';
    const token = await this.jwtService.signAsync(
      { sub: user.id, email: user.email, type: 'extension' },
      { expiresIn: expiresIn as never },
    );

    return { token, expiresIn, user: this.toPublicUser(user) };
  }

  private async issueTokens(user: Pick<User, 'id' | 'email'>): Promise<TokenPair> {
    const basePayload = { sub: user.id, email: user.email };

    const accessToken = await this.jwtService.signAsync({
      ...basePayload,
      type: 'access',
    });

    const refreshToken = await this.jwtService.signAsync(
      { ...basePayload, type: 'refresh' },
      {
        secret: this.refreshSecret(),
        expiresIn: (this.config.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '30d') as never,
      },
    );

    return { accessToken, refreshToken };
  }

  private refreshSecret(): string {
    return (
      this.config.get<string>('JWT_REFRESH_SECRET') ??
      this.config.get<string>('JWT_SECRET') ??
      'arcivo-dev-refresh-secret'
    );
  }

  private googleClient(clientId: string): OAuth2Client {
    if (!this.googleClientInstance) {
      this.googleClientInstance = new OAuth2Client(clientId);
    }
    return this.googleClientInstance;
  }

  private async suggestUsernames(base: string): Promise<string[]> {
    const year = new Date().getFullYear();
    const candidate = (prefix: string, suffix: string) => {
      const room = 30 - suffix.length;
      const stem = prefix.length <= room ? prefix : prefix.slice(0, room);
      return `${stem}${suffix}`;
    };
    const suffixOptions = ['_arcivo', '_archive', `_${year}`, '_hq', '_notes', '_saves'];
    const candidates = [
      ...suffixOptions.map((suffix) => candidate(base, suffix)),
      candidate('the_', base).slice(0, 30),
      ...Array.from({ length: 24 }, () =>
        candidate(base, `_${Math.floor(100 + Math.random() * 9900)}`),
      ),
    ].filter((name, index, all) => name !== base && all.indexOf(name) === index);

    const usernames = candidates.filter((name) => USERNAME_PATTERN.test(name));
    if (usernames.length === 0) return [];

    const taken = await this.prisma.user.findMany({
      where: {
        OR: [
          { username: { in: usernames } },
          { email: { in: usernames.map(generatedEmail) } },
        ],
      },
      select: { username: true, email: true },
    });
    const takenUsernames = new Set(taken.map((user) => user.username));
    const takenEmails = new Set(taken.map((user) => user.email));

    return usernames
      .filter((name) => !takenUsernames.has(name) && !takenEmails.has(generatedEmail(name)))
      .slice(0, 3);
  }

  private toPublicUser(user: User): PublicUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      username: user.username,
      avatarUrl: user.avatarUrl,
      age: user.age,
      occupation: user.occupation,
      bio: user.bio,
      location: user.location,
      website: user.website,
      deletionScheduledFor: user.deletionScheduledFor,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
    };
  }
}
