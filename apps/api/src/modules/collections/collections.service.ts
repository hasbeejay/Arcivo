import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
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

  async list(userId: string) {
    const collections = await this.prisma.collection.findMany({
      where: { userId },
      include: collectionInclude,
      orderBy: [{ createdAt: 'asc' }],
    });

    return collections.map(toCollectionResponse);
  }

  async findOne(userId: string, id: string) {
    return toCollectionResponse(await this.assertCollection(userId, id));
  }

  async create(userId: string, dto: CreateCollectionDto) {
    const existing = await this.prisma.collection.findFirst({
      where: { userId, name: dto.name },
      select: { id: true },
    });
    if (existing) throw new ConflictException('A collection with that name already exists.');

    const resourceIds = [...new Set(dto.resourceIds ?? [])];
    if (resourceIds.length) await this.assertResources(userId, resourceIds);

    try {
      const collection = await this.prisma.collection.create({
        data: {
          userId,
          name: dto.name,
          description: dto.description || null,
          color: dto.color ?? '#96B49E',
          icon: dto.icon ?? 'layers',
          items: {
            create: resourceIds.map((resourceId, index) => ({ resourceId, position: index })),
          },
        },
        include: collectionInclude,
      });

      return toCollectionResponse(collection);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A collection with that name already exists.');
      }
      throw error;
    }
  }

  async update(userId: string, id: string, dto: UpdateCollectionDto) {
    await this.assertCollection(userId, id);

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
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description || null } : {}),
          ...(dto.color !== undefined ? { color: dto.color } : {}),
          ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
        },
        include: collectionInclude,
      });

      return toCollectionResponse(collection);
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
    await this.assertCollection(userId, id);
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
    await this.assertCollection(userId, id);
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
