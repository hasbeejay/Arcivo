import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthRequestUser } from '../auth/interfaces/jwt-payload.interface.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import {
  AddCollectionItemDto,
  CreateCollectionDto,
  UpdateCollectionDto,
} from './dto/collection.dto.js';
import { CollectionsService } from './collections.service.js';

@UseGuards(JwtAuthGuard)
@Controller('collections')
export class CollectionsController {
  constructor(private readonly collectionsService: CollectionsService) {}

  @Get()
  list(@CurrentUser() user: AuthRequestUser) {
    return this.collectionsService.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthRequestUser, @Body() dto: CreateCollectionDto) {
    return this.collectionsService.create(user.id, dto);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthRequestUser, @Param('id') id: string) {
    return this.collectionsService.findOne(user.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthRequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateCollectionDto,
  ) {
    return this.collectionsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(200)
  remove(@CurrentUser() user: AuthRequestUser, @Param('id') id: string) {
    return this.collectionsService.remove(user.id, id);
  }

  @Post(':id/items')
  addItem(
    @CurrentUser() user: AuthRequestUser,
    @Param('id') id: string,
    @Body() dto: AddCollectionItemDto,
  ) {
    return this.collectionsService.addItem(user.id, id, dto);
  }

  @Delete(':id/items/:resourceId')
  @HttpCode(200)
  removeItem(
    @CurrentUser() user: AuthRequestUser,
    @Param('id') id: string,
    @Param('resourceId') resourceId: string,
  ) {
    return this.collectionsService.removeItem(user.id, id, resourceId);
  }
}
