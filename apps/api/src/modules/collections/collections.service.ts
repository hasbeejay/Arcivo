import { matchesRules, type Rules } from './rules.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';
import {
  AddCollectionItemDto,
  CreateCollectionDto,
  UpdateCollectionDto,
} from './dto/collection.dto.js';

const collectionInclude = {
  items: {
    orderBy: { position: 'asc' },
    include: {
      resource: {
        select: {
          id: true,
          title: true,
          url: true,
          resourceType: true,
          thumbnailUrl: true,
          faviconUrl: true,
          folderId: true,
          isFavorite: true,
          watchStatus: true,
          createdAt: true,
        },
      },
    },
  },
} satisfies Prisma.CollectionInclude;

type CollectionWithItems = Prisma.CollectionGetPayload<{ include: typeof collectionInclude }>;

function toCollectionResponse(collection: CollectionWithItems) {
  return {
    id: collection.id,
    name: collection.name,
    description: collection.description ?? '',
    color: collection.color,
    icon: collection.icon,
    rules: collection.rules,
    count: collection.items.length,
    items: collection.items.map((item) => ({
      id: item.resource.id,
      title: item.resource.title,
      url: item.resource.url,
      resourceType: item.resource.resourceType,
      thumbnailUrl: item.resource.thumbnailUrl,
      faviconUrl: item.resource.faviconUrl,
      folderId: item.resource.folderId,
      isFavorite: item.resource.isFavorite,
      position: item.position,
    })),
    createdAt: collection.createdAt,
    updatedAt: collection.updatedAt,
  };
}

@Injectable()
export class CollectionsService {
  constructor(private readonly prisma: PrismaService) {}

  private validateRules(rules?: Rules) {
    if (!rules || !Object.values(rules).some(Boolean)) {
      throw new BadRequestException('Choose at least one rule.');
    }
    return { ...rules };
  }

  private async resolve(userId: string, rows: CollectionWithItems[]) {
    const candidates = rows.some(row => row.rules) ? await this.prisma.resource.findMany({
      where: { userId },
      select: { ...collectionInclude.items.include.resource.select,
        tags: { select: { tagId: true } }, _count: { select: { notes: true } } },
      orderBy: { createdAt: 'desc' },
    }) : [];
    return rows.map(row => {
      const result = toCollectionResponse(row);
      if (!row.rules) return result;
      const items = candidates.filter(item => matchesRules(row.rules as Rules, {
        ...item, kind: item.resourceType === 'GENERAL' ? 'article' : item.resourceType.toLowerCase(),
        tagIds: item.tags.map(tag => tag.tagId), annotated: item._count.notes > 0,
      })).map(({ tags, _count, createdAt, ...resource }, position) => ({ ...resource, position }));
      return { ...result, items, count: items.length };
    });
  }

  async list(userId: string) {
    const collections = await this.prisma.collection.findMany({
      where: { userId },
      include: collectionInclude,
      orderBy: [{ createdAt: 'asc' }],
    });

    return this.resolve(userId, collections);
  }

  async findOne(userId: string, id: string) {
    return (await this.resolve(userId, [await this.assertCollection(userId, id)]))[0];
  }

  async create(userId: string, dto: CreateCollectionDto) {
    const existing = await this.prisma.collection.findFirst({
      where: { userId, name: dto.name },
      select: { id: true },
    });
    if (existing) throw new ConflictException('A collection with that name already exists.');

    const resourceIds = [...new Set(dto.resourceIds ?? [])];
    if (dto.rules && resourceIds.length) throw new BadRequestException('Smart collections manage their own membership.');
    if (resourceIds.length) await this.assertResources(userId, resourceIds);

    try {
      const collection = await this.prisma.collection.create({
        data: {
          userId,
          name: dto.name,
          rules: dto.rules ? this.validateRules(dto.rules) : undefined,
          description: dto.description || null,
          color: dto.color ?? '#96B49E',
          icon: dto.icon ?? 'layers',
          items: {
            create: resourceIds.map((resourceId, index) => ({ resourceId, position: index })),
          },
        },
        include: collectionInclude,
      });

      return (await this.resolve(userId, [collection]))[0];
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A collection with that name already exists.');
      }
      throw error;
    }
  }

  async update(userId: string, id: string, dto: UpdateCollectionDto) {
    const current = await this.assertCollection(userId, id);
    if (dto.rules && !current.rules) throw new BadRequestException('Create a new smart collection instead.');

    if (dto.name) {
      const conflict = await this.prisma.collection.findFirst({
        where: { userId, name: dto.name, id: { not: id } },
        select: { id: true },
      });
      if (conflict) throw new ConflictException('A collection with that name already exists.');
    }

    try {
      const collection = await this.prisma.collection.update({
        where: { id },
        data: {
          ...(dto.rules ? { rules: this.validateRules(dto.rules) } : {}),
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description || null } : {}),
          ...(dto.color !== undefined ? { color: dto.color } : {}),
          ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
        },
        include: collectionInclude,
      });

      return (await this.resolve(userId, [collection]))[0];
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A collection with that name already exists.');
      }
      throw error;
    }
  }

  async remove(userId: string, id: string) {
    await this.assertCollection(userId, id);
    await this.prisma.collection.delete({ where: { id } });
    return { deleted: true, id };
  }

  async addItem(userId: string, id: string, dto: AddCollectionItemDto) {
    if ((await this.assertCollection(userId, id)).rules) {
      throw new BadRequestException('Edit smart collection rules to change membership.');
    }
    await this.assertResources(userId, [dto.resourceId]);

    const last = await this.prisma.collectionItem.findFirst({
      where: { collectionId: id },
      orderBy: { position: 'desc' },
      select: { position: true },
    });

    await this.prisma.collectionItem.upsert({
      where: { collectionId_resourceId: { collectionId: id, resourceId: dto.resourceId } },
      create: { collectionId: id, resourceId: dto.resourceId, position: (last?.position ?? -1) + 1 },
      update: {},
    });

    return this.findOne(userId, id);
  }

  async removeItem(userId: string, id: string, resourceId: string) {
    if ((await this.assertCollection(userId, id)).rules) {
      throw new BadRequestException('Edit smart collection rules to change membership.');
    }
    await this.prisma.collectionItem.deleteMany({ where: { collectionId: id, resourceId } });
    return this.findOne(userId, id);
  }

  private async assertCollection(userId: string, id: string): Promise<CollectionWithItems> {
    const collection = await this.prisma.collection.findFirst({
      where: { id, userId },
      include: collectionInclude,
    });
    if (!collection) throw new NotFoundException('Collection not found.');
    return collection;
  }

  private async assertResources(userId: string, resourceIds: string[]) {
    const found = await this.prisma.resource.count({
      where: { id: { in: resourceIds }, userId },
    });
    if (found !== resourceIds.length) {
      throw new NotFoundException('One or more resources were not found.');
    }
  }
}
