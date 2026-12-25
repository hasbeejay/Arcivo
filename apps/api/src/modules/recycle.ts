import { ensureUniqueSave } from './resources/archive-key.js';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '../database/prisma.service.js';

type Tx = Prisma.TransactionClient;
type Kind = 'save' | 'folder' | 'collection' | 'tag' | 'note';
const ids = { select: { id: true } } as const;

// Capture memberships before the database detaches children or cascades join rows.
async function take(tx: Tx, userId: string, kind: Kind, id: string) {
  const where = { id, userId };
  switch (kind) {
    case 'save':
      return {
        kind,
        row: await tx.resource.delete({ where, include: { notes: ids, tags: true, collections: true } }),
      };
    case 'folder':
      return {
        kind,
        row: await tx.folder.delete({ where, include: { resources: ids, subfolders: ids } }),
      };
    case 'collection':
      return { kind, row: await tx.collection.delete({ where, include: { items: true } }) };
    case 'tag':
      return { kind, row: await tx.tag.delete({ where, include: { resources: true } }) };
    case 'note':
      return { kind, row: await tx.note.delete({ where }) };
  }
}

type Snapshot = Awaited<ReturnType<typeof take>>;

export async function recycle(tx: Tx, userId: string, kind: Kind, id: string) {
  const snapshot = await take(tx, userId, kind, id);
  const { row } = snapshot;
  await tx.recycleItem.create({
    data: {
      userId,
      kind,
      title: 'title' in row ? row.title : row.name,
      payload: JSON.parse(JSON.stringify(snapshot)),
    },
  });
}

export function recycleError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') throw new NotFoundException('Item not found.');
    if (error.code === 'P2002')
      throw new ConflictException('An item with that name already exists. Rename it before restoring.');
    if (error.code === 'P2034') throw new ConflictException('Your archive changed. Please try again.');
  }
  throw error;
}

export async function moveToBin(db: PrismaService, userId: string, kind: Kind, id: string) {
  await db
    .$transaction((tx) => recycle(tx, userId, kind, id), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    })
    .catch(recycleError);
  return { deleted: true, id };
}

const keys = (rows: { id: string }[]) => rows.map((row) => row.id);

export async function restore(tx: Tx, userId: string, id: string) {
  // Claim once. A failed restore rolls back the claim along with all other changes.
  const item = await tx.recycleItem.delete({ where: { id, userId } });
  const snapshot = item.payload as unknown as Snapshot;
  const resourceIds = async (values: string[]) =>
    keys(
      await tx.resource.findMany({
        where: { userId, id: { in: values } },
        ...ids,
      }),
    );
  const folder = async (value: string | null) =>
    value && (await tx.folder.count({ where: { id: value, userId } })) ? value : null;

  switch (snapshot.kind) {
    case 'save': {
      const { notes, tags, collections, ...row } = snapshot.row;
      await ensureUniqueSave(tx, userId, row.url);
      await tx.resource.create({ data: { ...row, userId, folderId: await folder(row.folderId) } });
      await tx.note.updateMany({
        where: { userId, id: { in: keys(notes) }, resourceId: null },
        data: { resourceId: row.id },
      });
      const validTags = await tx.tag.findMany({
        where: { userId, id: { in: tags.map((t) => t.tagId) } },
        ...ids,
      });
      await tx.resourceTag.createMany({
        data: validTags.map((t) => ({ tagId: t.id, resourceId: row.id })),
      });
      const validCollections = new Set(
        keys(
          await tx.collection.findMany({
            where: { userId, id: { in: collections.map((c) => c.collectionId) } },
            ...ids,
          }),
        ),
      );
      await tx.collectionItem.createMany({
        data: collections.filter((c) => validCollections.has(c.collectionId)),
      });
      break;
    }
    case 'folder': {
      const { resources, subfolders, ...row } = snapshot.row;
      await tx.folder.create({ data: { ...row, userId, parentId: await folder(row.parentId) } });
      await tx.resource.updateMany({
        where: { userId, id: { in: keys(resources) }, folderId: null },
        data: { folderId: row.id },
      });
      await tx.folder.updateMany({
        where: { userId, id: { in: keys(subfolders) }, parentId: null },
        data: { parentId: row.id },
      });
      break;
    }
    case 'collection': {
      const { items, rules, ...row } = snapshot.row;
      await tx.collection.create({ data: { ...row, userId, rules: rules ?? Prisma.DbNull } });
      const active = new Set(await resourceIds(items.map((i) => i.resourceId)));
      await tx.collectionItem.createMany({ data: items.filter((i) => active.has(i.resourceId)) });
      break;
    }
    case 'tag': {
      const { resources, ...row } = snapshot.row;
      await tx.tag.create({ data: { ...row, userId } });
      const active = await resourceIds(resources.map((r) => r.resourceId));
      await tx.resourceTag.createMany({
        data: active.map((resourceId) => ({ resourceId, tagId: row.id })),
      });
      break;
    }
    case 'note': {
      const row = snapshot.row;
      const resourceId = row.resourceId ? ((await resourceIds([row.resourceId]))[0] ?? null) : null;
      await tx.note.create({ data: { ...row, userId, resourceId } });
      break;
    }
    default:
      throw new ConflictException('This item could not be restored.');
  }
  return { restored: true, id: snapshot.row.id };
}
