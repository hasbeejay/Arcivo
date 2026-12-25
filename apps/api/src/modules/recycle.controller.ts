import { ArrayNotEmpty, IsArray, IsUUID } from 'class-validator';
import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { CurrentUser } from './auth/current-user.decorator.js';
import type { AuthRequestUser } from './auth/interfaces/jwt-payload.interface.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { recycleError, restore } from './recycle.js';

class EmptyBinDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  ids!: string[];
}

@UseGuards(JwtAuthGuard)
@Controller('recycle-bin')
export class RecycleController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  list(@CurrentUser() user: AuthRequestUser) {
    return this.db.recycleItem.findMany({
      where: { userId: user.id },
      select: { id: true, kind: true, title: true, deletedAt: true },
      orderBy: { deletedAt: 'desc' },
    });
  }

  @Post(':id/restore')
  @HttpCode(200)
  restore(@CurrentUser() user: AuthRequestUser, @Param('id') id: string) {
    return this.db.$transaction((tx) => restore(tx, user.id, id)).catch(recycleError);
  }

  // Only purge entries the user saw when confirming, even if another window deletes more.
  @Delete()
  empty(@CurrentUser() user: AuthRequestUser, @Body() body: EmptyBinDto) {
    return this.db.recycleItem.deleteMany({
      where: { userId: user.id, id: { in: body.ids } },
    });
  }

  @Delete(':id')
  async purge(@CurrentUser() user: AuthRequestUser, @Param('id') id: string) {
    await this.db.recycleItem
      .delete({ where: { id, userId: user.id }, select: { id: true } })
      .catch(recycleError);
    return { deleted: true };
  }
}
