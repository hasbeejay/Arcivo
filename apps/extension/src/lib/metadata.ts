import { categories, isWatchable, schemaCategory, type Category } from '../../../api/src/modules/scraper/catalog';
import type { PageMetadata } from './types';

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
      (parsed.hostname.includes('.') || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

/** Keep only fields accepted by the API's PageMetadataDto and clip to its limits. */
export function pickPageMetadata(raw: unknown): PageMetadata | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const record = raw as Record<string, unknown>;
  const result: PageMetadata = {};
  const kind = typeof record.schemaType === 'string' && schemaCategory(record.schemaType);
  if (kind) result.kind = kind;

  const textLimits = [
    ['title', 300],
    ['description', 1200],
    ['siteName', 120],
    ['author', 160],
  ] as const;
  for (const [key, limit] of textLimits) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) result[key] = value.trim().slice(0, limit);
  }

  const urlKeys = ['thumbnailUrl', 'faviconUrl'] as const;
  for (const key of urlKeys) {
    const value = record[key];
    if (
      typeof value === 'string' &&
      /^https?:\/\//i.test(value.trim()) &&
      value.trim().length <= 2048
    ) {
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

export function urlKey(value: string): string {
  try {
    const parsed = new URL(normalizeUrlInput(value));
    parsed.hash = '';
    // Keep meaningful query params; only drop common campaign trackers.
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$)/i.test(key)) parsed.searchParams.delete(key);
    }
    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/$/, '')}${
      parsed.search ? `?${parsed.searchParams.toString()}` : ''
    }`;
  } catch {
    return value.trim().toLowerCase();
  }
}

export function parseTags(input: string | string[]): string[] {
  const values = Array.isArray(input) ? input : input.split(',');
  const seen = new Set<string>();
  for (const value of values) {
    const tag = value.trim().replace(/^#/, '').toLowerCase().slice(0, 30);
    if (tag) seen.add(tag);
    if (seen.size >= 10) break;
  }
  return [...seen];
}

export function durationLabel(minutes: number, kind?: string): string {
  if (kind === 'music' || kind === 'podcast') return `${minutes} min listen`;
  if (kind && isWatchable(kind)) return `${minutes} min watch`;
  return `${minutes} min`;
}

export function resourceKind(resourceType?: string | null): Category | 'general' {
  const value = (resourceType || '').toLowerCase();
  if (value === 'general' || !value) return 'general';
  return Object.prototype.hasOwnProperty.call(categories, value) ? (value as Category) : 'general';
}

export function kindLabel(kind?: string | null, resourceType?: string | null): string {
  const value = (kind || resourceKind(resourceType) || 'general').toLowerCase();
  if (Object.prototype.hasOwnProperty.call(categories, value)) return categories[value as Category];
  if (value === 'general' || value === 'link') return 'Link';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function hostLabel(url?: string | null): string {
  if (!url) return '';
  try {
    return new URL(normalizeUrlInput(url)).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function relativeTime(value?: string | null): string {
  if (!value) return '';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  const diff = Math.max(0, Date.now() - timestamp);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return 'Just now';
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'A';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function readTimeLabel(
  readingMinutes?: number | null,
  durationMinutes?: number | null,
  kind?: string | null,
): string | null {
  if (durationMinutes && durationMinutes > 0) return durationLabel(durationMinutes, kind || undefined);
  if (readingMinutes && readingMinutes > 0) return `${readingMinutes} min`;
  return null;
}
