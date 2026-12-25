import { catalogCategory, netflixId, streamingProvider, type Category } from './catalog.js';
export type ScrapedResourceType = Category | 'general';

export type ScrapedSource =
  | 'opengraph'
  | 'jsonld'
  | 'youtube'
  | 'openlibrary'
  | 'googlebooks'
  | 'spotify'
  | 'soundcloud'
  | 'vimeo'
  | 'tiktok'
  | 'instagram'
  | 'twitter'
  | 'medium'
  | 'github'
  | 'oembed'
  | 'page'
  | 'fallback';

export interface ScrapedMetadata {
  url: string;
  title: string;
  description: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
  siteName?: string;
  author?: string;
  resourceType: ScrapedResourceType;
  source: ScrapedSource;
  durationMinutes?: number;
}

export interface PageMetadataHints {
  kind?: Category;
  title?: string;
  description?: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
  siteName?: string;
  author?: string;
}

export interface ParsedPageMetadata {
  title?: string;
  description?: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
  siteName?: string;
  author?: string;
  resourceType?: ScrapedResourceType;
  durationMinutes?: number;
  usedOpenGraph?: boolean;
  usedJsonLd?: boolean;
}

const ISBN_PATTERN = /(97[89][\d-]{10,16}|\b\d{9}[\dXx]\b)/;

/** Extract the first ISBN-10 / ISBN-13 from a URL path or query string. */
export function extractIsbn(url: string): string | null {
  try {
    const parsed = new URL(url);
    const decoded = decodeURIComponent(`${parsed.pathname} ${parsed.search}`);
    const match = decoded.match(ISBN_PATTERN);
    if (!match) return null;
    const digits = match[1].replace(/[-\s]/g, '').toUpperCase();
    return digits.length === 10 || digits.length === 13 ? digits : null;
  } catch {
    return null;
  }
}

/** Convert an ISO-8601 duration (PT1H2M3S) to rounded minutes. */
export function durationToMinutes(duration: string | undefined): number | undefined {
  if (!duration) return undefined;
  const match = duration.trim().match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match || !match.slice(1).some(Boolean)) return undefined;
  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const seconds = Number(match[4] ?? 0);
  return Math.max(1, Math.round(days * 1440 + hours * 60 + minutes + seconds / 60));
}

/** Convert a raw number of seconds (number or numeric string) to rounded minutes. */
export function secondsToMinutes(seconds: number | string | undefined): number | undefined {
  if (seconds === undefined || seconds === null || seconds === '') return undefined;
  const value = typeof seconds === 'number' ? seconds : Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return Math.max(1, Math.round(value / 60));
}

export function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (matchesDomain(host, 'youtu.be')) {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[0-9A-Za-z_-]{11}$/.test(id) ? id : null;
    }
    if (!matchesDomain(host, 'youtube.com') && !matchesDomain(host, 'youtube-nocookie.com')) return null;
    const v = parsed.searchParams.get('v');
    if (v && /^[0-9A-Za-z_-]{11}$/.test(v)) return v;
    const match = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([0-9A-Za-z_-]{11})(?:\/|$)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function matchesDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Best-effort resource type classification from a URL alone. */
export function inferResourceTypeFromUrl(url: string): ScrapedResourceType {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    const category = catalogCategory(parsed);
    if (category) return category;
    if (host.includes('spotify.com') || host.includes('soundcloud.com') || host.includes('bandcamp.com')) {
      return 'music';
    }
    if (host === 'music.apple.com' || (host.includes('apple.com') && path.includes('/music/'))) {
      return 'music';
    }
    if (['youtube.com', 'youtube-nocookie.com', 'youtu.be', 'vimeo.com'].some(domain => matchesDomain(host, domain))) {
      return 'video';
    }
    if (host.includes('tiktok.com') || host.includes('twitch.tv')) return 'video';
    if (host.includes('instagram.com')) {
      return /\/(?:reel|reels|tv)\//.test(path) ? 'video' : 'article';
    }
    if (host.includes('arxiv.org') || host.includes('doi.org') || host.includes('acm.org') || host.includes('ieee.org')) {
      return 'paper';
    }
    if (host.includes('github.com') || host.includes('gitlab.com') || host.includes('gist.github.com')) {
      return 'code';
    }
    if (host.includes('reddit.com') || host.includes('news.ycombinator.com') || host.includes('twitter.com') || (host === 'x.com' || host.endsWith('.x.com'))) {
      return 'thread';
    }
    if (host.includes('openlibrary.org') || host.includes('goodreads.com') || host.includes('books.google.') || host.includes('bookshop.org')) {
      return 'book';
    }
    return 'article';
  } catch {
    return 'general';
  }
}

export function isKnownRichProvider(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return ['youtube.com', 'youtube-nocookie.com', 'youtu.be', 'spotify.com', 'soundcloud.com',
      'vimeo.com', 'tiktok.com', 'instagram.com', 'twitter.com', 'x.com', 'github.com',
      'gitlab.com', 'openlibrary.org', 'goodreads.com'].some(domain => matchesDomain(host, domain))
      || /^books\.google\.[a-z.]+$/.test(host);
  } catch {
    return false;
  }
}

/** Resolve a possibly relative URL and only allow http(s) results. */
export function resolveHttpUrl(value: string | undefined | null, base?: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const resolved = base ? new URL(trimmed, base) : new URL(trimmed);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return undefined;
    return resolved.href;
  } catch {
    return undefined;
  }
}

export function faviconForUrl(url: string): string | undefined {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '');
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`;
  } catch {
    return undefined;
  }
}

export function cleanText(value: string | undefined | null, maxLength = 1200): string {
  if (!value) return '';
  const cleaned = value.replace(/\s+/g, ' ').trim();
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1).trimEnd()}…` : cleaned;
}

export function titleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const slug = parsed.pathname.split('/').filter(Boolean).pop();
    if (slug) {
      const cleaned = slug
        .replace(/\.(html?|php|md)$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      if (cleaned.length > 3) {
        return cleaned.replace(/\b\w/g, (character) => character.toUpperCase()).slice(0, 120);
      }
    }
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'Untitled resource';
  }
}

const SITE_LABELS: Record<string, string> = {
  'youtube.com': 'YouTube',
  'youtube-nocookie.com': 'YouTube',
  'youtu.be': 'YouTube',
  'spotify.com': 'Spotify',
  'soundcloud.com': 'SoundCloud',
  'vimeo.com': 'Vimeo',
  'tiktok.com': 'TikTok',
  'instagram.com': 'Instagram',
  'twitter.com': 'X',
  'x.com': 'X',
  'github.com': 'GitHub',
  'openlibrary.org': 'Open Library',
  'goodreads.com': 'Goodreads',
  'books.google.com': 'Google Books',
};

export function siteLabelForUrl(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    for (const [domain, label] of Object.entries(SITE_LABELS)) {
      if (host === domain || host.endsWith(`.${domain}`)) return label;
    }
    return host;
  } catch {
    return 'Web';
  }
}

/**
 * Deterministic metadata from the URL itself. Always succeeds so saving any
 * valid link produces a useful archive entry even when providers are blocked.
 */
export function buildFallbackMetadata(
  url: string,
  overrides: Partial<ScrapedMetadata> = {},
): ScrapedMetadata {
  const inferred = inferResourceTypeFromUrl(url);
  const parsed = resolveHttpUrl(url) ? new URL(url) : undefined;
  const provider = parsed && streamingProvider(parsed);
  const id = parsed && netflixId(parsed);
  const hostname = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url;
    }
  })();
  return {
    url,
    title: overrides.title?.trim() || (id ? 'Netflix title ' + id : provider || hostname),
    description: overrides.description?.trim() || '',
    thumbnailUrl: overrides.thumbnailUrl || undefined,
    faviconUrl: overrides.faviconUrl || faviconForUrl(url),
    siteName: overrides.siteName || provider || hostname,
    author: overrides.author || undefined,
    resourceType: overrides.resourceType ?? (inferred === 'article' ? 'general' : inferred),
    source: overrides.source ?? 'fallback',
    durationMinutes: overrides.durationMinutes,
  };
}

function firstNonEmpty(...values: Array<string | undefined | null>): string | undefined {
  for (const value of values) {
    if (value && value.trim()) return value.trim();
  }
  return undefined;
}

/** Prefer freshly scraped fields, then active-tab hints, then fallbacks. */
export function mergeMetadata(
  primary: ScrapedMetadata | null,
  hints?: PageMetadataHints | null,
): ScrapedMetadata | null {
  if (!primary && !hints) return null;
  if (!primary) return null;
  const useHints = primary.source === 'fallback' || hints?.title === undefined;
  return {
    ...primary,
    title: firstNonEmpty(
      primary.source === 'fallback' ? undefined : primary.title,
      hints?.title,
      primary.title,
    ) ?? primary.title,
    description: firstNonEmpty(
      primary.source === 'fallback' ? undefined : primary.description,
      hints?.description,
      primary.description,
    ) ?? '',
    thumbnailUrl: useHints
      ? firstNonEmpty(primary.thumbnailUrl, hints?.thumbnailUrl) ?? undefined
      : firstNonEmpty(primary.thumbnailUrl, hints?.thumbnailUrl) ?? undefined,
    faviconUrl: firstNonEmpty(primary.faviconUrl, hints?.faviconUrl),
    siteName: firstNonEmpty(primary.siteName, hints?.siteName),
    author: firstNonEmpty(primary.author, hints?.author),
  };
}
