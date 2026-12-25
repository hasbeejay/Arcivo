import { RecycleController } from './modules/recycle.controller.js';
import { FridayController } from './modules/friday.controller.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CollectionsModule } from './modules/collections/collections.module.js';
import { FavoritesModule } from './modules/favorites/favorites.module.js';
import { FoldersModule } from './modules/folders/folders.module.js';
import { NotesModule } from './modules/notes/notes.module.js';
import { ResourcesModule } from './modules/resources/resources.module.js';
import { ScraperModule } from './modules/scraper/scraper.module.js';
import { SearchModule } from './modules/search/search.module.js';
import { TagsModule } from './modules/tags/tags.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', 'apps/api/.env'],
    }),
    DatabaseModule,
    ScraperModule,
    AuthModule,
    FoldersModule,
    NotesModule,
    ResourcesModule,
    TagsModule,
    CollectionsModule,
    FavoritesModule,
    SearchModule,
  ],
  controllers: [AppController, FridayController, RecycleController],
  providers: [AppService],
})
export class AppModule {}
