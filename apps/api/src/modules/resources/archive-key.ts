import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { netflixId } from '../scraper/catalog.js';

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

export async function duplicate(db: Prisma.TransactionClient, userId: string, url: string) {
  const key = archiveKey(url);
  const rows = await db.resource.findMany({
    where: { userId },
    select: { id: true, url: true, title: true, folder: { select: { name: true } } },
  });
  const match = rows.find((row) => archiveKey(row.url) === key);
  return match ? { id: match.id, title: match.title, folder: match.folder?.name ?? 'Unfiled' } : null;
}

export async function ensureUniqueSave(tx: Prisma.TransactionClient, userId: string, url: string) {
  // Serialize competing extension and web saves of the same URL for this account.
  const lock = userId + ':' + archiveKey(url);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))`;
  const existing = await duplicate(tx, userId, url);
  if (existing)
    throw new ConflictException({
      message: 'Already archived in ' + existing.folder + ' as “' + existing.title + '”.',
      existing,
    });
}
