import { Module } from '@nestjs/common';
import { ResourcesModule } from '../resources/resources.module.js';
import { FavoritesController } from './favorites.controller.js';

@Module({
  imports: [ResourcesModule],
  controllers: [FavoritesController],
})
export class FavoritesModule {}
