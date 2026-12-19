import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthRequestUser } from '../auth/interfaces/jwt-payload.interface.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { QueryResourcesDto } from '../resources/dto/query-resources.dto.js';
import { SearchService } from './search.service.js';

@UseGuards(JwtAuthGuard)
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  search(@CurrentUser() user: AuthRequestUser, @Query() query: QueryResourcesDto) {
    return this.searchService.search(user.id, query);
  }
}
