import { isWatchable, netflixId } from '../scraper/catalog.js';
import { noteTitle } from '../notes/note-title.js';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, ResourceType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';
import {
  buildFallbackMetadata,
  cleanText,
  inferResourceTypeFromUrl,
  isKnownRichProvider,
  resolveHttpUrl,
  ScraperService,
  type PageMetadataHints,
  type ScrapedMetadata,
} from '../scraper/scraper.service.js';
import { CreateResourceDto } from './dto/create-resource.dto.js';
import { PageMetadataDto } from './dto/page-metadata.dto.js';
import { PreviewResourceDto } from './dto/preview-resource.dto.js';
import { QueryResourcesDto } from './dto/query-resources.dto.js';
import { UpdateResourceDto } from './dto/update-resource.dto.js';

// Preserve meaningful query values and hash-based application routes.
export function archiveKey(raw: string) {
  const url = new URL(raw);
  const netflix = netflixId(url);
  if (netflix) return 'netflix:' + netflix;
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_.*|fbclid|gclid|msclkid)$/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  if (!/^#(\/|!)/.test(url.hash)) url.hash = '';
  return url.origin + url.pathname.replace(/\/+$/, '') + url.search + url.hash;
}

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
  MUSIC: 3,
  MOVIE: 0,
  SERIES: 0,
  EPISODE: 0,
  STREAMING: 0,
  PODCAST: 0,
  GAME: 0,
  COURSE: 0,
  PRODUCT: 0,
  RECIPE: 0,
  PLACE: 0,
  EVENT: 0,
  DOCUMENT: 0,
  IMAGE: 0,
  APP: 0,
  GENERAL: 5,
};

const SCRAPED_TYPE: Record<ScrapedMetadata['resourceType'], ResourceType> = {
  article: ResourceType.ARTICLE,
  video: ResourceType.VIDEO,
  book: ResourceType.BOOK,
  paper: ResourceType.PAPER,
  code: ResourceType.CODE,
  thread: ResourceType.THREAD,
  music: ResourceType.MUSIC,
  movie: ResourceType.MOVIE,
  series: ResourceType.SERIES,
  episode: ResourceType.EPISODE,
  streaming: ResourceType.STREAMING,
  podcast: ResourceType.PODCAST,
  game: ResourceType.GAME,
  course: ResourceType.COURSE,
  product: ResourceType.PRODUCT,
  recipe: ResourceType.RECIPE,
  place: ResourceType.PLACE,
  event: ResourceType.EVENT,
  document: ResourceType.DOCUMENT,
  image: ResourceType.IMAGE,
  app: ResourceType.APP,
  general: ResourceType.GENERAL,
};

function defaultWatchStatus(kind: ResourceType, previous?: ResourceType) {
  if (!isWatchable(kind)) return null;
  // Leave explicit statuses (including cleared ones) alone when refining a title.
  const titles: ResourceType[] = ['MOVIE', 'SERIES', 'EPISODE', 'STREAMING'];
  if (titles.includes(kind) && (!previous || !isWatchable(previous))) return 'later';
  return undefined;
}

function deriveResourceType(url: string): ResourceType {
  const inferred = inferResourceTypeFromUrl(url);
  return SCRAPED_TYPE[inferred];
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
      orderBy: [orderBy, { id: 'asc' }],
      skip: query.offset ?? 0,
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

  private async duplicate(db: Prisma.TransactionClient, userId: string, url: string) {
    const key = archiveKey(url);
    const rows = await db.resource.findMany({
      where: { userId }, select: { id: true, url: true, title: true, folder: { select: { name: true } } },
    });
    const match = rows.find(row => archiveKey(row.url) === key);
    return match ? { id: match.id, title: match.title, folder: match.folder?.name ?? 'Unfiled' } : null;
  }

  async preview(dto: PreviewResourceDto, userId: string) {
    const url = dto.url.trim();
    const meta = await this.resolveMetadata(url, dto.pageMetadata, { allowNetwork: true });
    const resourceType = SCRAPED_TYPE[meta.resourceType] ?? ResourceType.GENERAL;
    return {
      url,
      duplicate: await this.duplicate(this.prisma, userId, url),
      title: cleanText(meta.title, 300),
      description: cleanText(meta.description, 1200),
      resourceType,
      kind: meta.resourceType === 'general' ? 'article' : meta.resourceType,
      thumbnailUrl: meta.thumbnailUrl ?? null,
      faviconUrl: meta.faviconUrl ?? null,
      siteName: meta.siteName ?? null,
      author: meta.author ?? null,
      durationMinutes: meta.durationMinutes ?? null,
      readingMinutes: meta.durationMinutes ?? READING_MINUTES[resourceType],
      source: meta.source,
    };
  }

  private normalizeHints(raw?: PageMetadataDto | PageMetadataHints): PageMetadataHints | undefined {
    if (!raw) return undefined;
    const hints: PageMetadataHints = {};
    if (raw.kind) hints.kind = raw.kind;
    if (raw.title?.trim()) hints.title = cleanText(raw.title, 300);
    if (raw.description?.trim()) hints.description = cleanText(raw.description, 1200);
    const thumbnailUrl = resolveHttpUrl(raw.thumbnailUrl);
    if (thumbnailUrl) hints.thumbnailUrl = thumbnailUrl;
    const faviconUrl = resolveHttpUrl(raw.faviconUrl);
    if (faviconUrl) hints.faviconUrl = faviconUrl;
    if (raw.siteName?.trim()) hints.siteName = cleanText(raw.siteName, 120);
    if (raw.author?.trim()) hints.author = cleanText(raw.author, 160);
    return Object.keys(hints).length > 0 ? hints : undefined;
  }

  private metadataFromHints(url: string, hints: PageMetadataHints): ScrapedMetadata {
    const inferred = inferResourceTypeFromUrl(url);
    const meta = buildFallbackMetadata(url, {
      resourceType: hints.kind,
      title: hints.title,
      description: hints.description,
      thumbnailUrl: hints.thumbnailUrl,
      faviconUrl: hints.faviconUrl,
      siteName: hints.siteName,
      author: hints.author,
      source: 'page',
    });
    if (meta.resourceType === 'general' && inferred === 'article') meta.resourceType = 'article';
    return meta;
  }

  private mergeScrapedWithHints(
    scraped: ScrapedMetadata,
    hints?: PageMetadataHints,
  ): ScrapedMetadata {
    if (!hints) return scraped;
    const preferHints = scraped.source === 'fallback';
    const title = cleanText(
      (preferHints ? hints.title || scraped.title : scraped.title || hints.title) ?? scraped.title,
      300,
    );
    const description = cleanText(
      (preferHints ? hints.description || scraped.description : scraped.description || hints.description) ?? '',
      1200,
    );
    const thumbnailUrl = preferHints
      ? hints.thumbnailUrl || scraped.thumbnailUrl
      : scraped.thumbnailUrl || hints.thumbnailUrl;
    const siteName = preferHints
      ? hints.siteName || scraped.siteName
      : scraped.siteName || hints.siteName;
    const author = preferHints ? hints.author || scraped.author : scraped.author || hints.author;
    return {
      ...scraped,
      resourceType: hints.kind && ['streaming','article','general','video'].includes(scraped.resourceType) ? hints.kind : scraped.resourceType,
      title: title || scraped.title,
      description,
      thumbnailUrl,
      faviconUrl: scraped.faviconUrl || hints.faviconUrl,
      siteName,
      author,
      source: preferHints && hints.title ? 'page' : scraped.source,
    };
  }

  private async resolveMetadata(
    url: string,
    rawHints: PageMetadataDto | PageMetadataHints | undefined,
    options: { allowNetwork: boolean; bypassCache?: boolean },
  ): Promise<ScrapedMetadata> {
    const hints = this.normalizeHints(rawHints);
    const networkAllowed = options.allowNetwork && process.env.NODE_ENV !== 'test';
    const completeHints = Boolean(hints?.title && hints.thumbnailUrl);

    if (!networkAllowed || (completeHints && !isKnownRichProvider(url))) {
      return hints ? this.metadataFromHints(url, hints) : buildFallbackMetadata(url);
    }

    try {
      const scraped = await this.scraper.scrapeUrl(url, { bypassCache: options.bypassCache });
      return this.mergeScrapedWithHints(scraped, hints);
    } catch (error) {
      this.logger.warn(
        `Metadata scrape failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return hints ? this.metadataFromHints(url, hints) : buildFallbackMetadata(url);
    }
  }

  // Repair old or expired artwork without overwriting edited titles, descriptions or notes.
  async refreshPreview(userId: string, id: string) {
    const resource = await this.prisma.resource.findFirst({
      where: { id, userId }, select: { url: true, thumbnailUrl: true },
    });
    if (!resource) throw new NotFoundException('Resource not found.');
    if (resource.thumbnailUrl?.startsWith('data:image/')) return { thumbnailUrl: resource.thumbnailUrl };
    const meta = await this.resolveMetadata(resource.url, undefined, { allowNetwork: true });
    const thumbnailUrl = meta.thumbnailUrl ?? null;
    if (thumbnailUrl && thumbnailUrl !== resource.thumbnailUrl) {
      await this.prisma.resource.updateMany({
        where: { id, userId, thumbnailUrl: resource.thumbnailUrl }, data: { thumbnailUrl },
      });
    }
    return { thumbnailUrl };
  }

  async refreshMetadata(userId: string, id: string) {
    const existing = await this.prisma.resource.findFirst({
      where: { id, userId },
      include: resourceInclude,
    });
    if (!existing) {
      throw new NotFoundException('Resource not found.');
    }
    // Keep automated tests deterministic and offline.
    if (process.env.NODE_ENV === 'test') {
      return this.toResponse(existing);
    }

    let meta: ScrapedMetadata;
    try {
      meta = await this.scraper.scrapeUrl(existing.url, { bypassCache: true });
    } catch (error) {
      this.logger.warn(
        `Metadata refresh failed for ${existing.url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return this.toResponse(existing);
    }
    if (meta.source === 'fallback') {
      return this.toResponse(existing);
    }

    const detected = SCRAPED_TYPE[meta.resourceType];
    const resourceType = existing.typeLocked ||
      (['MOVIE','SERIES','EPISODE'].includes(existing.resourceType) && ['STREAMING','GENERAL','ARTICLE','VIDEO'].includes(detected))
      ? existing.resourceType : detected;
    const updated = await this.prisma.resource.update({
      where: { id },
      data: {
        title: existing.titleLocked ? existing.title : cleanText(meta.title || existing.title, 300),
        watchStatus: defaultWatchStatus(resourceType, existing.resourceType),
        description: cleanText(meta.description, 1200) || existing.description,
        thumbnailUrl: existing.thumbnailUrl?.startsWith('data:image/')
          ? existing.thumbnailUrl : meta.thumbnailUrl ?? existing.thumbnailUrl,
        faviconUrl: meta.faviconUrl ?? existing.faviconUrl,
        siteName: meta.siteName ?? existing.siteName,
        author: meta.author ?? existing.author,
        durationMinutes: meta.durationMinutes ?? existing.durationMinutes,
        resourceType,
        readingMinutes:
          meta.durationMinutes ?? existing.readingMinutes ?? READING_MINUTES[resourceType],
      },
      include: resourceInclude,
    });
    return this.toResponse(updated);
  }

  async create(userId: string, dto: CreateResourceDto) {
    if (dto.folderId) await this.assertFolder(userId, dto.folderId);

    const url = dto.url.trim();
    const meta = await this.resolveMetadata(url, dto.pageMetadata, { allowNetwork: true });
    let title = dto.title?.trim() || meta.title;
    let description = dto.description?.trim() || meta.description;
    let resourceType = dto.resourceType ?? SCRAPED_TYPE[meta.resourceType] ?? deriveResourceType(url);
    const thumbnailUrl = dto.tabPreview ?? meta.thumbnailUrl ?? null;
    const faviconUrl = meta.faviconUrl ?? null;
    const siteName = meta.siteName ?? null;
    const author = meta.author ?? null;
    const durationMinutes = meta.durationMinutes ?? null;
    const note = dto.note?.trim();

    const created = await this.prisma.$transaction(async (tx) => {
      // Serialize competing extension and web saves of the same URL for this account.
      const lock = userId + ':' + archiveKey(url);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))`;
      const existing = await this.duplicate(tx, userId, url);
      if (existing) throw new ConflictException({
        message: 'Already archived in ' + existing.folder + ' as “' + existing.title + '”.', existing,
      });
      const resource = await tx.resource.create({
        data: {
          userId,
          url,
          title: cleanText(title || titleFromUrl(url), 300),
          titleLocked: !!dto.title?.trim(),
          typeLocked: !!dto.resourceType,
          watchStatus: defaultWatchStatus(resourceType),
          description: cleanText(description, 1200) || null,
          resourceType,
          folderId: dto.folderId ?? null,
          thumbnailUrl,
          faviconUrl,
          siteName,
          author,
          durationMinutes,
          readingMinutes: durationMinutes ?? READING_MINUTES[resourceType],
        },
      });

      await this.attachTags(tx, userId, resource.id, normalizeTags(dto.tags));

      if (note) {
        await tx.note.create({
          data: {
            userId,
            resourceId: resource.id,
            title: noteTitle(note),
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
      select: { id: true, resourceType: true, durationMinutes: true },
    });

    if (!existing) {
      throw new NotFoundException('Resource not found.');
    }

    const kind = dto.resourceType ?? existing.resourceType;
    if (dto.watchStatus && !isWatchable(kind)) throw new BadRequestException('Only video saves have a watch status.');
    if (dto.folderId) await this.assertFolder(userId, dto.folderId);

    await this.prisma.$transaction(async (tx) => {
      await tx.resource.update({
        where: { id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim().slice(0, 300), titleLocked: true } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
          ...(dto.resourceType ? { resourceType: kind, typeLocked: true,
            readingMinutes: existing.durationMinutes ?? READING_MINUTES[kind] } : {}),
          trail: dto.trail,
          watchStatus: dto.watchStatus !== undefined ? dto.watchStatus : defaultWatchStatus(kind, existing.resourceType),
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
                title: noteTitle(body),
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
      trail: resource.trail,
      watchStatus: resource.watchStatus,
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
      siteName: resource.siteName,
      author: resource.author,
      durationMinutes: resource.durationMinutes ?? null,
      readingMinutes:
        resource.readingMinutes ?? resource.durationMinutes ?? READING_MINUTES[resource.resourceType],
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
