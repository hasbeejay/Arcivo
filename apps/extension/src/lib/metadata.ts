import { schemaCategory, isWatchable } from '../../../api/src/modules/scraper/catalog';
import type { PageMetadata } from './api';

export function normalizeUrlInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(normalizeUrlInput(value));
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname.includes('.') || parsed.hostname === 'localhost')
    );
  } catch {
    return false;
  }
}

/** Keep only fields accepted by the API's PageMetadataDto. */
export function pickPageMetadata(raw: unknown): PageMetadata | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const record = raw as Record<string, unknown>;
  const result: PageMetadata = {};
  const kind = typeof record.schemaType === 'string' && schemaCategory(record.schemaType);
  if (kind) result.kind = kind;
  const textKeys = ['title', 'description', 'siteName', 'author'] as const;
  for (const key of textKeys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) result[key] = value.trim();
  }
  const urlKeys = ['thumbnailUrl', 'faviconUrl'] as const;
  for (const key of urlKeys) {
    const value = record[key];
    if (typeof value === 'string' && /^https?:\/\//i.test(value.trim())) {
      result[key] = value.trim();
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export function sameUrl(a: string, b: string): boolean {
  const left = normalizeUrlInput(a);
  const right = normalizeUrlInput(b);
  if (!left || !right) return false;
  try {
    const first = new URL(left);
    const second = new URL(right);
    first.hash = '';
    second.hash = '';
    return first.href.replace(/\/$/, '') === second.href.replace(/\/$/, '');
  } catch {
    return left === right;
  }
}

export function durationLabel(minutes: number, kind?: string): string {
  if (kind === 'music' || kind === 'podcast') return `${minutes} min listen`;
  if (kind && isWatchable(kind)) return `${minutes} min watch`;
  return `${minutes} min`;
}
