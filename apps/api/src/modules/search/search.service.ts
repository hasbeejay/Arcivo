import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';
import { QueryResourcesDto } from '../resources/dto/query-resources.dto.js';
import { ResourcesService } from '../resources/resources.service.js';

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function excerpt(markdown: string): string {
  const plain = markdown
    .replace(/[#>*_`\-\[\]()!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > 180 ? `${plain.slice(0, 177)}…` : plain;
}

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resourcesService: ResourcesService,
  ) {}

  async search(userId: string, query: QueryResourcesDto) {
    const term = query.q?.trim() ?? '';
    const resources = await this.resourcesService.list(userId, query);
    const notes = term ? await this.searchNotes(userId, term, query.limit ?? 50) : [];

    return { query: term, resources, notes };
  }

  private async searchNotes(userId: string, term: string, limit: number) {
    const like = `%${escapeLike(term)}%`;
    let ids: { id: string }[] = [];

    try {
      ids = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT n."id"
        FROM "notes" n
        WHERE n."user_id" = ${userId}
          AND (
            n."search_vector" @@ websearch_to_tsquery('english', ${term})
            OR n."title" ILIKE ${like}
            OR n."content_markdown" ILIKE ${like}
          )
        ORDER BY ts_rank_cd(n."search_vector", websearch_to_tsquery('english', ${term})) DESC,
                 n."updated_at" DESC
        LIMIT ${limit}
      `);
    } catch {
      ids = [];
    }

    if (ids.length === 0) return [];

    const notes = await this.prisma.note.findMany({
      where: { userId, id: { in: ids.map((row) => row.id) } },
      include: { resource: { select: { id: true, title: true, url: true } } },
    });
    const order = new Map(ids.map((row, index) => [row.id, index]));
    notes.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

    return notes.map((note) => ({
      id: note.id,
      title: note.title,
      excerpt: excerpt(note.contentMarkdown),
      resourceId: note.resourceId,
      resource: note.resource,
      updatedAt: note.updatedAt,
    }));
  }
}
