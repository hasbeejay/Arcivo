import { Module } from '@nestjs/common';
import { ResourcesModule } from '../resources/resources.module.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

@Module({
  imports: [ResourcesModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
