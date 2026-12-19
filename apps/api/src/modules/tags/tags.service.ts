import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';
import { CreateTagDto, UpdateTagDto } from './dto/tag.dto.js';

const tagWithCount = {
  _count: { select: { resources: true } },
} satisfies Prisma.TagInclude;

type TagWithCount = Prisma.TagGetPayload<{ include: typeof tagWithCount }>;

function toTagResponse(tag: TagWithCount) {
  return {
    id: tag.id,
    name: tag.name,
    color: tag.color ?? '#96B49E',
    count: tag._count.resources,
  };
}

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const tags = await this.prisma.tag.findMany({
      where: { userId },
      include: tagWithCount,
      orderBy: [{ name: 'asc' }],
    });

    return tags.map(toTagResponse);
  }

  async create(userId: string, dto: CreateTagDto) {
    const existing = await this.prisma.tag.findFirst({
      where: { userId, name: dto.name },
      select: { id: true },
    });
    if (existing) throw new ConflictException('A tag with that name already exists.');

    try {
      const tag = await this.prisma.tag.create({
        data: {
          userId,
          name: dto.name,
          color: dto.color ?? '#96B49E',
        },
        include: tagWithCount,
      });

      return toTagResponse(tag);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A tag with that name already exists.');
      }
      throw error;
    }
  }

  async update(userId: string, id: string, dto: UpdateTagDto) {
    const existing = await this.prisma.tag.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Tag not found.');

    if (dto.name) {
      const conflict = await this.prisma.tag.findFirst({
        where: { userId, name: dto.name, id: { not: id } },
        select: { id: true },
      });
      if (conflict) throw new ConflictException('A tag with that name already exists.');
    }

    try {
      const tag = await this.prisma.tag.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.color !== undefined ? { color: dto.color } : {}),
        },
        include: tagWithCount,
      });

      return toTagResponse(tag);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A tag with that name already exists.');
      }
      throw error;
    }
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.tag.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Tag not found.');

    await this.prisma.tag.delete({ where: { id } });
    return { deleted: true, id };
  }
}
