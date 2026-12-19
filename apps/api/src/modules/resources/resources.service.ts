import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, ResourceType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';
import { ScraperService, type ScrapedMetadata } from '../scraper/scraper.service.js';
import { CreateResourceDto } from './dto/create-resource.dto.js';
import { QueryResourcesDto } from './dto/query-resources.dto.js';
import { UpdateResourceDto } from './dto/update-resource.dto.js';

const resourceInclude = {
  folder: true,
  tags: { include: { tag: true } },
  notes: { orderBy: { updatedAt: 'desc' }, take: 1 },
} satisfies Prisma.ResourceInclude;

type ResourceWithRelations = Prisma.ResourceGetPayload<{ include: typeof resourceInclude }>;

const READING_MINUTES: Record<ResourceType, number> = {
  ARTICLE: 6,
  VIDEO: 40,
  BOOK: 240,
  PAPER: 25,
  CODE: 8,
  THREAD: 5,
  GENERAL: 5,
};

const SCRAPED_TYPE: Record<ScrapedMetadata['resourceType'], ResourceType> = {
  article: ResourceType.ARTICLE,
  video: ResourceType.VIDEO,
  book: ResourceType.BOOK,
  code: ResourceType.CODE,
  general: ResourceType.GENERAL,
};

function deriveResourceType(url: string): ResourceType {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (/(youtube|youtu\.be|vimeo)/.test(host)) return ResourceType.VIDEO;
    if (/(arxiv|doi\.org|acm\.org|ieee)/.test(host)) return ResourceType.PAPER;
    if (/(github|gitlab)/.test(host)) return ResourceType.CODE;
    if (/(reddit|news\.ycombinator|x\.com|twitter)/.test(host)) return ResourceType.THREAD;
    if (/(goodreads|books)/.test(host)) return ResourceType.BOOK;
    return ResourceType.ARTICLE;
  } catch {
    return ResourceType.ARTICLE;
  }
}

function titleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const slug = parsed.pathname.split('/').filter(Boolean).pop();
    if (slug) {
      const cleaned = slug
        .replace(/\.(html?|php|md)$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      if (cleaned.length > 3) {
        return cleaned
          .replace(/\b\w/g, (character) => character.toUpperCase())
          .slice(0, 120);
      }
    }
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'Untitled resource';
  }
}

function normalizeTags(tags: string[] | undefined): string[] {
  if (!tags) return [];
  return [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))].slice(0, 10);
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

@Injectable()
export class ResourcesService {
  private readonly logger = new Logger(ResourcesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scraper: ScraperService,
  ) {}

  async list(userId: string, query: QueryResourcesDto) {
    const where = this.buildWhere(userId, query);
    const take = query.limit ?? 200;
    const search = query.q?.trim();

    if (search) {
      return this.searchWithRank(userId, query, where, take, search);
    }

    const orderBy: Prisma.ResourceOrderByWithRelationInput =
      query.sort === 'oldest'
        ? { createdAt: 'asc' }
        : query.sort === 'title'
          ? { title: 'asc' }
          : { createdAt: 'desc' };

    const resources = await this.prisma.resource.findMany({
      where,
      include: resourceInclude,
      orderBy,
      take,
    });

    return resources.map((resource) => this.toResponse(resource));
  }

  /**
   * Full-text ranked search. Uses the generated `search_vector` column + GIN
   * index for ranked matches and trigram indexes for fuzzy / partial matches.
   */
  private async searchWithRank(
    userId: string,
    query: QueryResourcesDto,
    where: Prisma.ResourceWhereInput,
    take: number,
    search: string,
  ) {
    const like = `%${escapeLike(search)}%`;
    let rows: { id: string; rank: number }[] = [];

    try {
      rows = await this.prisma.$queryRaw<{ id: string; rank: number }[]>(Prisma.sql`
        SELECT r."id",
               ts_rank_cd(r."search_vector", websearch_to_tsquery('english', ${search}))
                 + similarity(coalesce(r."title", ''), ${search}) AS rank
        FROM "resources" r
        WHERE r."user_id" = ${userId}
          AND r."is_archived" = false
          AND (
            r."search_vector" @@ websearch_to_tsquery('english', ${search})
            OR r."title" ILIKE ${like}
            OR coalesce(r."description", '') ILIKE ${like}
            OR r."url" ILIKE ${like}
            OR EXISTS (
              SELECT 1 FROM "resource_tags" rt JOIN "tags" t ON t."id" = rt."tag_id"
              WHERE rt."resource_id" = r."id" AND t."name" ILIKE ${like}
            )
            OR EXISTS (
              SELECT 1 FROM "notes" n
              WHERE n."resource_id" = r."id"
                AND (n."title" ILIKE ${like} OR n."content_markdown" ILIKE ${like})
            )
            OR EXISTS (
              SELECT 1 FROM "folders" f
              WHERE f."id" = r."folder_id" AND f."name" ILIKE ${like}
            )
          )
        ORDER BY rank DESC, r."created_at" DESC
        LIMIT 500
      `);
    } catch (error) {
      this.logger.warn(
        `Ranked search failed, falling back to plain filter: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      const fallback = await this.prisma.resource.findMany({
        where: {
          AND: [
            where,
            {
              OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { url: { contains: search, mode: 'insensitive' } },
                { tags: { some: { tag: { name: { contains: search, mode: 'insensitive' } } } } },
              ],
            },
          ],
        },
        include: resourceInclude,
        orderBy: { createdAt: 'desc' },
        take,
      });
      return fallback.map((resource) => this.toResponse(resource));
    }

    if (rows.length === 0) return [];

    const rankById = new Map(rows.map((row) => [row.id, Number(row.rank)]));
    const ids = rows.map((row) => row.id);
    const resources = await this.prisma.resource.findMany({
      where: { AND: [where, { id: { in: ids } }] },
      include: resourceInclude,
    });

    const sort = query.sort ?? 'relevance';
    const sorted = [...resources].sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      if (sort === 'oldest') return a.createdAt.getTime() - b.createdAt.getTime();
      if (sort === 'newest') return b.createdAt.getTime() - a.createdAt.getTime();
      return (
        (rankById.get(b.id) ?? 0) - (rankById.get(a.id) ?? 0) ||
        b.createdAt.getTime() - a.createdAt.getTime()
      );
    });

    return sorted.slice(0, take).map((resource) => this.toResponse(resource));
  }

  private buildWhere(userId: string, query: QueryResourcesDto): Prisma.ResourceWhereInput {
    const where: Prisma.ResourceWhereInput = { userId, isArchived: false };

    if (query.folderId) where.folderId = query.folderId;
    if (query.favorite !== undefined) where.isFavorite = query.favorite;
    if (query.type) where.resourceType = query.type;

    const and: Prisma.ResourceWhereInput[] = [];
    if (query.tags?.length) {
      for (const name of query.tags) {
        and.push({ tags: { some: { tag: { name } } } });
      }
    }
    if (query.anyTags?.length) {
      and.push({ OR: query.anyTags.map((name) => ({ tags: { some: { tag: { name } } } })) });
    }
    if (and.length) where.AND = and;

    return where;
  }

  async findOne(userId: string, id: string) {
    const resource = await this.prisma.resource.findFirst({
      where: { id, userId },
      include: resourceInclude,
    });

    if (!resource) {
      throw new NotFoundException('Resource not found.');
    }

    return this.toResponse(resource);
  }

  async create(userId: string, dto: CreateResourceDto) {
    if (dto.folderId) await this.assertFolder(userId, dto.folderId);

    const url = dto.url.trim();
    let title = dto.title?.trim();
    let description = dto.description?.trim();
    let resourceType = dto.resourceType;
    let thumbnailUrl: string | null = null;
    let faviconUrl: string | null = null;

    // External metadata enrichment (Open Graph scraper, YouTube Data API,
    // Open Library and Google Books). Skipped in tests so the suite stays offline.
    if (process.env.NODE_ENV !== 'test') {
      try {
        const meta = await this.scraper.scrapeUrl(url);
        if (!title && meta.title) title = meta.title;
        if (!description && meta.description) description = meta.description;
        thumbnailUrl = meta.thumbnailUrl ?? null;
        faviconUrl = meta.faviconUrl ?? null;
        if (!resourceType && meta.resourceType) resourceType = SCRAPED_TYPE[meta.resourceType];
      } catch (error) {
        this.logger.warn(
          `Metadata scrape failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }

    resourceType = resourceType ?? deriveResourceType(url);
    const note = dto.note?.trim();

    const created = await this.prisma.$transaction(async (tx) => {
      const resource = await tx.resource.create({
        data: {
          userId,
          url,
          title: (title || titleFromUrl(url)).slice(0, 300),
          description: description?.slice(0, 1200) || null,
          resourceType,
          folderId: dto.folderId ?? null,
          thumbnailUrl,
          faviconUrl,
          readingMinutes: READING_MINUTES[resourceType],
        },
      });

      await this.attachTags(tx, userId, resource.id, normalizeTags(dto.tags));

      if (note) {
        await tx.note.create({
          data: {
            userId,
            resourceId: resource.id,
            title: 'Quick note',
            contentMarkdown: note,
          },
        });
      }

      return resource;
    });

    return this.findOne(userId, created.id);
  }

  async update(userId: string, id: string, dto: UpdateResourceDto) {
    const existing = await this.prisma.resource.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Resource not found.');
    }

    if (dto.folderId) await this.assertFolder(userId, dto.folderId);

    await this.prisma.$transaction(async (tx) => {
      await tx.resource.update({
        where: { id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim().slice(0, 300) } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
          ...(dto.resourceType !== undefined ? { resourceType: dto.resourceType } : {}),
          ...(dto.isFavorite !== undefined ? { isFavorite: dto.isFavorite } : {}),
          ...(dto.folderId !== undefined ? { folderId: dto.folderId } : {}),
        },
      });

      if (dto.tags !== undefined) {
        await tx.resourceTag.deleteMany({ where: { resourceId: id } });
        await this.attachTags(tx, userId, id, normalizeTags(dto.tags));
      }

      if (dto.note !== undefined) {
        const note = await tx.note.findFirst({
          where: { userId, resourceId: id },
          orderBy: { updatedAt: 'desc' },
        });
        const body = dto.note.trim();

        if (body) {
          if (note) {
            await tx.note.update({
              where: { id: note.id },
              data: { contentMarkdown: body },
            });
          } else {
            await tx.note.create({
              data: {
                userId,
                resourceId: id,
                title: 'Quick note',
                contentMarkdown: body,
              },
            });
          }
        } else if (note) {
          await tx.note.delete({ where: { id: note.id } });
        }
      }
    });

    return this.findOne(userId, id);
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.resource.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Resource not found.');
    }

    await this.prisma.resource.delete({ where: { id } });
    return { deleted: true };
  }

  private async attachTags(
    tx: Prisma.TransactionClient,
    userId: string,
    resourceId: string,
    tags: string[],
  ) {
    for (const name of tags) {
      const tag = await tx.tag.upsert({
        where: { userId_name: { userId, name } },
        create: { userId, name, color: '#96B49E' },
        update: {},
      });

      await tx.resourceTag.create({
        data: { resourceId, tagId: tag.id },
      });
    }
  }

  private async assertFolder(userId: string, folderId: string) {
    const folder = await this.prisma.folder.findFirst({
      where: { id: folderId, userId },
      select: { id: true },
    });

    if (!folder) {
      throw new NotFoundException('Folder not found.');
    }
  }

  private toResponse(resource: ResourceWithRelations) {
    const summary = resource.aiSummary
      ? resource.aiSummary
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
      : [];
    const note = resource.notes[0];

    return {
      id: resource.id,
      url: resource.url,
      title: resource.title,
      description: resource.description ?? '',
      resourceType: resource.resourceType,
      folderId: resource.folderId,
      folder: resource.folder
        ? {
            id: resource.folder.id,
            name: resource.folder.name,
            color: resource.folder.color,
            description: resource.folder.description ?? '',
          }
        : null,
      tags: resource.tags.map((entry) => entry.tag.name),
      isFavorite: resource.isFavorite,
      isArchived: resource.isArchived,
      hasSnapshot: Boolean(resource.contentSnapshot),
      thumbnailUrl: resource.thumbnailUrl,
      faviconUrl: resource.faviconUrl,
      readingMinutes: resource.readingMinutes ?? READING_MINUTES[resource.resourceType],
      aiSummary: summary,
      note: note
        ? {
            title: note.title,
            body: note.contentMarkdown,
            updatedAt: note.updatedAt,
          }
        : null,
      createdAt: resource.createdAt,
      updatedAt: resource.updatedAt,
    };
  }
}
