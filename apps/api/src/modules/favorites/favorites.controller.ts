import { Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthRequestUser } from '../auth/interfaces/jwt-payload.interface.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { ResourcesService } from '../resources/resources.service.js';

@UseGuards(JwtAuthGuard)
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Get()
  list(@CurrentUser() user: AuthRequestUser) {
    return this.resourcesService.list(user.id, { favorite: true, sort: 'newest' });
  }

  @Post(':resourceId')
  add(@CurrentUser() user: AuthRequestUser, @Param('resourceId') resourceId: string) {
    return this.resourcesService.update(user.id, resourceId, { isFavorite: true });
  }

  @Delete(':resourceId')
  @HttpCode(200)
  remove(@CurrentUser() user: AuthRequestUser, @Param('resourceId') resourceId: string) {
    return this.resourcesService.update(user.id, resourceId, { isFavorite: false });
  }
}
