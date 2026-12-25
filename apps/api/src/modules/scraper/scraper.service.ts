import { catalogCategory, netflixId, streamingProvider } from './catalog.js';
import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import type { Readable } from 'node:stream';
import {
  buildFallbackMetadata,
  cleanText,
  durationToMinutes,
  extractIsbn,
  extractYouTubeId,
  faviconForUrl,
  inferResourceTypeFromUrl,
  isKnownRichProvider,
  matchesDomain,
  resolveHttpUrl,
  secondsToMinutes,
  type PageMetadataHints,
  type ScrapedMetadata,
  type ScrapedResourceType,
  type ScrapedSource,
} from './metadata.utils.js';
import {
  parseHtmlMetadata,
  parseMediumFeed,
  parseSpotifyEmbed,
  parseTweetEmbed,
  type OEmbedPayload,
} from './page-parsers.js';

export {
  buildFallbackMetadata,
  cleanText,
  extractIsbn,
  extractYouTubeId,
  durationToMinutes,
  faviconForUrl,
  inferResourceTypeFromUrl,
  isKnownRichProvider,
  resolveHttpUrl,
  secondsToMinutes,
};
export type { PageMetadataHints, ScrapedMetadata, ScrapedResourceType, ScrapedSource };
export { parseHtmlMetadata, parseSpotifyEmbed, parseTweetEmbed };

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

const API_HEADERS = {
  ...BROWSER_HEADERS,
  Accept: 'application/json, text/plain, */*',
};

const PUBLIC_PAGE_HEADERS = {
  'User-Agent': 'Arcivo/0.1 (link preview)',
  Accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml',
};

const API_TIMEOUT = 4500;
const PAGE_TIMEOUT = 6500;
const MAX_HTML_BYTES = 2_000_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const FALLBACK_TTL_MS = 60 * 1000;

interface FetchOptions {
  headers?: Record<string, string>;
  timeout?: number;
  maxContentLength?: number;
}

interface ScrapeOptions {
  bypassCache?: boolean;
}

interface FetchedPage {
  url: string;
  html?: string;
  isImage?: boolean;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function finalResponseUrl(response: unknown, fallback: string): string {
  const request = (response as { request?: { res?: { responseUrl?: string } } })?.request;
  return resolveHttpUrl(request?.res?.responseUrl) ?? fallback;
}

async function readHtml(body: Readable | string): Promise<string> {
  if (typeof body === 'string') return body.slice(0, MAX_HTML_BYTES);
  const chunks: Buffer[] = [];
  let remaining = MAX_HTML_BYTES;
  for await (const chunk of body) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    const prefix = bytes.subarray(0, remaining);
    chunks.push(prefix);
    remaining -= prefix.length;
    if (!remaining) break;
  }
  return Buffer.concat(chunks).toString('utf8');
}

function canonicalTikTok(url: string): string | undefined {
  const { hostname, pathname } = new URL(url);
  if (!matchesDomain(hostname, 'tiktok.com')) return undefined;
  const post = pathname.match(/^\/@[\w.-]+\/(?:video|photo)\/\d+\/?$/)?.[0];
  return post ? `https://www.tiktok.com${post.replace(/\/$/, '')}` : undefined;
}

function instagramPost(url: string) {
  const { hostname, pathname } = new URL(url);
  if (!matchesDomain(hostname, 'instagram.com')) return undefined;
  const match = pathname.match(/^\/(?:(?!share\/)([\w.]+)\/)?(p|reels?|tv)\/([\w-]+)(?:\/|$)/);
  if (!match) return undefined;
  const [, author, segment, shortcode] = match;
  const type = segment === 'reels' ? 'reel' : segment;
  return { author, type, shortcode, url: `https://www.instagram.com/${type}/${shortcode}/` };
}

function mediumArticle(url: string) {
  const { hostname, pathname } = new URL(url);
  if (!matchesDomain(hostname, 'medium.com')) return undefined;
  const segments = pathname.split('/').filter(Boolean);
  const id = segments.at(-1)?.match(/(?:^|-)([0-9a-f]{8,12})$/i)?.[1];
  if (!id) return undefined;
  if (hostname !== 'medium.com' && hostname !== 'www.medium.com' && hostname !== 'link.medium.com') {
    return { id, feed: `https://${hostname}/feed` };
  }

  const authorOrPublication = segments[0]?.replace(/^%40/i, '@');
  if (segments.length < 2 || !/^@?[\w-]+$/.test(authorOrPublication) || authorOrPublication === 'p') return undefined;
  return { id, feed: `https://medium.com/feed/${authorOrPublication}` };
}

@Injectable()
export class ScraperService {
  private readonly logger = new Logger(ScraperService.name);
  private readonly cache = new Map<string, { value: ScrapedMetadata; expiresAt: number }>();

  async scrapeUrl(url: string, options: ScrapeOptions = {}): Promise<ScrapedMetadata> {
    const normalized = resolveHttpUrl(url) ?? url.trim();
    if (!/^https?:\/\//i.test(normalized)) {
      return buildFallbackMetadata(normalized);
    }

    const cacheable = process.env.NODE_ENV !== 'test';
    if (cacheable && !options.bypassCache) {
      const cached = this.cache.get(normalized);
      if (cached && cached.expiresAt > Date.now()) return cached.value;
    }

    let result: ScrapedMetadata;
    try {
      result = await this.scrapeUncached(normalized);
      if (!result.thumbnailUrl && result.resourceType === 'book') {
        const isbn = extractIsbn(normalized);
        const edition = new URL(normalized).pathname.match(/\/books\/(OL\d+M)\b/i)?.[1];
        const lookup = isbn ? 'isbn/' + isbn : edition ? 'olid/' + edition : null;
        if (lookup) result.thumbnailUrl = 'https://covers.openlibrary.org/b/' + lookup + '-L.jpg?default=false';
      }
      if (result.thumbnailUrl?.startsWith('http://books.google.')) {
        result.thumbnailUrl = result.thumbnailUrl.replace('http:', 'https:');
      }
    } catch (error) {
      this.logger.warn(
        `Metadata scrape failed for ${normalized}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      result = buildFallbackMetadata(normalized);
    }

    if (cacheable) {
      if (this.cache.size > 500) this.cache.clear();
      const ttl = result.source === 'fallback' ? FALLBACK_TTL_MS : CACHE_TTL_MS;
      this.cache.set(normalized, { value: result, expiresAt: Date.now() + ttl });
    }
    return result;
  }

  private async scrapeUncached(url: string): Promise<ScrapedMetadata> {
    const host = hostOf(url);
    const parsed = new URL(url);
    const netflix = netflixId(parsed);
    if (netflix) {
      const page = await this.handleUniversal('https://www.netflix.com/title/' + netflix);
      return { ...page, url, siteName: 'Netflix' };
    }
    if (streamingProvider(parsed)) return this.handleUniversal(url);
    if (['youtube.com', 'youtube-nocookie.com', 'youtu.be'].some(domain => matchesDomain(host, domain))) {
      return this.handleYouTube(url);
    }
    if (host.includes('spotify.com')) return this.handleSpotify(url);
    if (host.includes('soundcloud.com')) return this.handleSoundCloud(url);
    if (host.includes('vimeo.com')) return this.handleVimeo(url);
    if (matchesDomain(host, 'tiktok.com')) return this.handleTikTok(url);
    if (matchesDomain(host, 'instagram.com')) return this.handleInstagram(url);
    if (host === 'x.com' || host.endsWith('.x.com') || host.includes('twitter.com')) return this.handleTwitter(url);
    if (host === 'github.com' || host === 'www.github.com') return this.handleGitHub(url);

    const isbn = extractIsbn(url);
    if (isbn && (host.includes('openlibrary.org') || host.includes('books.google') || host.includes('goodreads'))) {
      const openLibrary = await this.handleOpenLibrary(url, isbn);
      if (openLibrary) return openLibrary;
      const google = await this.handleGoogleBooks(url, isbn);
      if (google) return google;
    }
    if (host.includes('books.google')) {
      const google = await this.handleGoogleBooks(url);
      if (google) return google;
    }

    if (/\.(?:jpe?g|webp|avif|gif|png)$/i.test(new URL(url).pathname)) {
      return buildFallbackMetadata(url, { thumbnailUrl: url, source: 'page' });
    }
    if (/\.(?:pdf|docx?|xlsx?|pptx?|odt|csv|txt|mp4|webm|m4v|mov|mp3|flac|wav|m4a|epub|mobi)$/i.test(parsed.pathname)) {
      return buildFallbackMetadata(url);
    }
    return this.handleUniversal(url);
  }

  private async get<T>(url: string, options: FetchOptions = {}): Promise<T | null> {
    try {
      const response = await axios.get<T>(url, {
        headers: options.headers ?? API_HEADERS,
        timeout: options.timeout ?? API_TIMEOUT,
        maxRedirects: 5,
        maxContentLength: options.maxContentLength ?? MAX_HTML_BYTES,
      });
      return response.data;
    } catch (error) {
      this.logger.debug(
        `Metadata request failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return null;
    }
  }

  private async fetchPage(url: string): Promise<FetchedPage | null> {
    try {
      const response = await axios.get<Readable | string>(url, {
        headers: PUBLIC_PAGE_HEADERS,
        timeout: PAGE_TIMEOUT,
        signal: AbortSignal.timeout(PAGE_TIMEOUT),
        maxRedirects: 5,
        responseType: 'stream',
        validateStatus: status => status >= 200 && status < 500,
      });
      const finalUrl = finalResponseUrl(response, url);
      const contentType = String(response.headers?.['content-type'] ?? '');
      if (response.status >= 400) {
        if (typeof response.data !== 'string') response.data.destroy();
        return { url: finalUrl };
      }
      const isImage = /^image\/(jpeg|webp|avif|gif|png)\b/i.test(contentType);
      if (isImage || /^(?:audio\/|video\/|application\/(?:octet-stream|pdf))/i.test(contentType)) {
        if (typeof response.data !== 'string') response.data.destroy();
        return { url: finalUrl, isImage };
      }
      return { url: finalUrl, html: await readHtml(response.data) };
    } catch (error) {
      this.logger.debug(
        `Page metadata fetch failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return null;
    }
  }

  private async genericScrape(
    url: string,
    fallback: ScrapedMetadata,
    source?: ScrapedSource,
    lockType = false,
  ): Promise<ScrapedMetadata | null> {
    return this.pageMetadata(await this.fetchPage(url), fallback, source, lockType);
  }

  private pageMetadata(
    page: FetchedPage | null,
    fallback: ScrapedMetadata,
    source?: ScrapedSource,
    lockType = false,
  ): ScrapedMetadata | null {
    if (!page) return null;
    if (page.isImage) return { ...fallback, thumbnailUrl: page.url, source: 'page' };
    if (!page.html?.trim()) return null;
    const finalUrl = new URL(page.url);
    const provider = streamingProvider(new URL(fallback.url));
    const social = source === 'instagram' || source === 'tiktok' || source === 'youtube';
    const gated = provider || social || matchesDomain(finalUrl.hostname, 'linkedin.com');
    if (gated && /\/(?:login|signin|sign-in|signup|auth|authwall|checkpoint)(?:\/|$)/i.test(finalUrl.pathname)) return null;
    if (source === 'youtube' && !matchesDomain(finalUrl.hostname, 'youtube.com') && !matchesDomain(finalUrl.hostname, 'youtu.be') && !matchesDomain(finalUrl.hostname, 'youtube-nocookie.com')) return null;
    if (source === 'instagram' && !matchesDomain(finalUrl.hostname, 'instagram.com')) return null;
    if (source === 'tiktok' && !matchesDomain(finalUrl.hostname, 'tiktok.com')) return null;

    const parsed = parseHtmlMetadata(page.html, page.url);
    if (/^(?:just a moment\W*|attention required!?(?: \| cloudflare)?|access denied|sign in \| linkedin|linkedin login[^|]*)$/i.test(parsed.title ?? '') && !parsed.usedJsonLd) return null;
    const boilerplate = source === 'tiktok' ? /^tiktok(?:\s*[-|]\s*make your day)?$/i : undefined;
    const title = parsed.title && !(social && parsed.title === fallback.siteName) && !boilerplate?.test(parsed.title)
      ? parsed.title : undefined;
    const description = source === 'instagram' && /create an account or log in to instagram/i.test(parsed.description ?? '')
      ? undefined : parsed.description;
    if (!title && !description && !parsed.thumbnailUrl) return null;

    const catalog = catalogCategory(new URL(fallback.url));
    const inferred = inferResourceTypeFromUrl(page.url);
    const resourceType = lockType ? fallback.resourceType :
      catalog && (!parsed.resourceType || ['article', 'video', 'music'].includes(parsed.resourceType))
        ? catalog
        : parsed.resourceType ?? (inferred === 'general' ? 'article' : inferred);
    return {
      ...fallback,
      title: title ?? fallback.title,
      description: description ?? fallback.description,
      thumbnailUrl: parsed.thumbnailUrl ?? fallback.thumbnailUrl,
      faviconUrl: parsed.faviconUrl ?? fallback.faviconUrl,
      siteName: provider ?? parsed.siteName ?? fallback.siteName,
      author: parsed.author ?? fallback.author,
      resourceType,
      source: source ?? (parsed.usedOpenGraph ? 'opengraph' : parsed.usedJsonLd ? 'jsonld' : 'page'),
      durationMinutes: parsed.durationMinutes ?? fallback.durationMinutes,
    };
  }

  private async handleUniversal(url: string): Promise<ScrapedMetadata> {
    const fallback = buildFallbackMetadata(url);
    const fetched = await this.fetchPage(url);
    const page = this.pageMetadata(fetched, fallback);
    if (page?.thumbnailUrl && page.title !== fallback.title) return page;

    const article = mediumArticle(fetched?.url ?? url);
    if (!article) return page ?? fallback;
    const feed = await this.fetchPage(article.feed);
    const item = feed?.html && parseMediumFeed(feed.html, article.id, fetched?.url ?? url);
    if (!item) return page ?? fallback;
    return {
      ...fallback,
      ...page,
      title: item.title ?? page?.title ?? fallback.title,
      description: page?.description || item.description || fallback.description,
      thumbnailUrl: page?.thumbnailUrl ?? item.thumbnailUrl,
      author: page?.author ?? item.author,
      siteName: page?.siteName ?? 'Medium',
      resourceType: 'article',
      source: 'medium',
    };
  }

  private async handleYouTube(url: string): Promise<ScrapedMetadata> {
    const videoId = extractYouTubeId(url);
    const fallback = buildFallbackMetadata(url, {
      title: videoId ? 'YouTube video' : 'YouTube',
      description: videoId ? 'Video on YouTube' : '',
      thumbnailUrl: videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : undefined,
      faviconUrl: 'https://www.youtube.com/favicon.ico',
      siteName: 'YouTube',
      resourceType: 'video',
    });
    if (!videoId) return (await this.genericScrape(url, fallback, 'youtube', true)) ?? fallback;

    const key = process.env.YOUTUBE_API_KEY?.trim();
    if (key) {
      try {
        const response = await axios.get('https://www.googleapis.com/youtube/v3/videos', {
          params: { part: 'snippet,contentDetails', id: videoId, key },
          timeout: 5000,
        });
        const item = response.data?.items?.[0];
        if (item) {
          const thumbnails = item.snippet?.thumbnails ?? {};
          const thumbnailUrl =
            thumbnails.maxres?.url ?? thumbnails.high?.url ?? thumbnails.medium?.url ?? fallback.thumbnailUrl;
          return {
            url,
            title: cleanText(item.snippet?.title ?? fallback.title, 300),
            description: cleanText(item.snippet?.description ?? '', 1200),
            thumbnailUrl,
            faviconUrl: fallback.faviconUrl,
            siteName: 'YouTube',
            author: item.snippet?.channelTitle ? cleanText(item.snippet.channelTitle, 160) : undefined,
            resourceType: 'video',
            source: 'youtube',
            durationMinutes: durationToMinutes(item.contentDetails?.duration),
          };
        }
      } catch (error) {
        this.logger.debug(
          `YouTube Data API failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }

    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const oembed = await this.get<OEmbedPayload>(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`,
    );
    if (oembed?.title) {
      return {
        url,
        title: cleanText(oembed.title, 300),
        description: cleanText(
          oembed.author_name ? `Video by ${oembed.author_name} on YouTube` : 'Video on YouTube',
          1200,
        ),
        thumbnailUrl: resolveHttpUrl(oembed.thumbnail_url) ?? fallback.thumbnailUrl,
        faviconUrl: fallback.faviconUrl,
        siteName: 'YouTube',
        author: oembed.author_name ? cleanText(oembed.author_name, 160) : undefined,
        resourceType: 'video',
        source: 'youtube',
      };
    }

    return (await this.genericScrape(watchUrl, fallback, 'youtube', true)) ?? fallback;
  }

  private async handleSpotify(url: string): Promise<ScrapedMetadata> {
    const entity = url.match(/\/(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/);
    const entityType = entity?.[1];
    const entityId = entity?.[2];
    const embedUrl = entityType && entityId
      ? `https://open.spotify.com/embed/${entityType}/${entityId}`
      : null;
    const fallback = buildFallbackMetadata(url, {
      title: entityType ? `Spotify ${entityType}` : 'Spotify',
      description: 'Listen on Spotify',
      faviconUrl: 'https://open.spotify.com/favicon.ico',
      siteName: 'Spotify',
      resourceType: entityType === 'episode' || entityType === 'show' ? 'podcast' : 'music',
    });

    const [oembed, embedHtml] = await Promise.all([
      this.get<OEmbedPayload>(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`),
      embedUrl
        ? this.get<string>(embedUrl, {
            headers: { ...BROWSER_HEADERS, Accept: 'text/html' },
            timeout: PAGE_TIMEOUT,
          })
        : Promise.resolve(null),
    ]);
    const embed = embedHtml ? parseSpotifyEmbed(embedHtml, url) : {};
    const title = embed.title ?? oembed?.title;
    const thumbnailUrl = resolveHttpUrl(embed.thumbnailUrl ?? oembed?.thumbnail_url);

    if (!title && !thumbnailUrl && !embed.durationMinutes) {
      return (await this.genericScrape(url, fallback, 'spotify', true)) ?? fallback;
    }

    const author = embed.author;
    const kindLabel = entityType === 'episode' ? 'Podcast episode' : entityType === 'show' ? 'Podcast' : entityType === 'album' ? 'Album' : entityType === 'playlist' ? 'Playlist' : 'Song';
    const description = author
      ? `${kindLabel} by ${author} on Spotify`
      : embed.entityType === 'episode'
        ? 'Podcast episode on Spotify'
        : 'Listen on Spotify';
    return {
      url,
      title: cleanText(title ?? fallback.title, 300),
      description,
      thumbnailUrl,
      faviconUrl: fallback.faviconUrl,
      siteName: 'Spotify',
      author,
      resourceType: entityType === 'episode' || entityType === 'show' ? 'podcast' : 'music',
      source: 'spotify',
      durationMinutes: embed.durationMinutes,
    };
  }

  private async handleSoundCloud(url: string): Promise<ScrapedMetadata> {
    const slug = (() => {
      try {
        const segment = new URL(url).pathname.split('/').filter(Boolean).pop();
        return segment ? segment.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : undefined;
      } catch {
        return undefined;
      }
    })();
    const fallback = buildFallbackMetadata(url, {
      title: slug || 'SoundCloud audio',
      description: 'Listen on SoundCloud',
      faviconUrl: 'https://soundcloud.com/favicon.ico',
      siteName: 'SoundCloud',
      resourceType: 'music',
    });
    const oembed = await this.get<OEmbedPayload>(
      `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(url)}`,
    );
    if (oembed?.title) {
      return {
        url,
        title: cleanText(oembed.title, 300),
        description: cleanText(
          oembed.description ?? (oembed.author_name ? `Track by ${oembed.author_name} on SoundCloud` : 'Listen on SoundCloud'),
          1200,
        ),
        thumbnailUrl: resolveHttpUrl(oembed.thumbnail_url),
        faviconUrl: fallback.faviconUrl,
        siteName: 'SoundCloud',
        author: oembed.author_name ? cleanText(oembed.author_name, 160) : undefined,
        resourceType: 'music',
        source: 'soundcloud',
      };
    }
    return (await this.genericScrape(url, fallback, 'soundcloud', true)) ?? fallback;
  }

  private async handleVimeo(url: string): Promise<ScrapedMetadata> {
    const fallback = buildFallbackMetadata(url, {
      title: 'Vimeo video',
      description: 'Video on Vimeo',
      faviconUrl: 'https://vimeo.com/favicon.ico',
      siteName: 'Vimeo',
      resourceType: 'video',
    });
    const oembed = await this.get<OEmbedPayload>(
      `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url)}`,
    );
    if (oembed?.title) {
      return {
        url,
        title: cleanText(oembed.title, 300),
        description: cleanText(oembed.description ?? (oembed.author_name ? `Video by ${oembed.author_name}` : ''), 1200),
        thumbnailUrl: resolveHttpUrl(oembed.thumbnail_url),
        faviconUrl: fallback.faviconUrl,
        siteName: 'Vimeo',
        author: oembed.author_name ? cleanText(oembed.author_name, 160) : undefined,
        resourceType: 'video',
        source: 'vimeo',
        durationMinutes: secondsToMinutes(oembed.duration),
      };
    }
    return (await this.genericScrape(url, fallback, 'vimeo', true)) ?? fallback;
  }

  private async handleTikTok(url: string): Promise<ScrapedMetadata> {
    const direct = canonicalTikTok(url);
    const sharedPage = direct ? null : await this.fetchPage(url);
    const canonical = direct ?? (sharedPage ? canonicalTikTok(sharedPage.url) : undefined);
    const handle = canonical?.match(/@([A-Za-z0-9._-]+)/)?.[1];
    const fallback = buildFallbackMetadata(url, {
      title: handle ? `TikTok by @${handle}` : 'TikTok video',
      description: 'Post on TikTok',
      faviconUrl: 'https://www.tiktok.com/favicon.ico',
      siteName: 'TikTok',
      author: handle,
      resourceType: canonical?.includes('/photo/') ? 'image' : 'video',
    });
    const oembed = canonical ? await this.get<OEmbedPayload>(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(canonical)}`,
    ) : null;
    const title = cleanText(oembed?.title ?? '', 300);
    const author = cleanText(oembed?.author_name ?? '', 160);
    const thumbnailUrl = resolveHttpUrl(oembed?.thumbnail_url, canonical);
    const page = title && thumbnailUrl ? null : (sharedPage
      ? this.pageMetadata(sharedPage, fallback, 'tiktok', true)
      : canonical ? await this.genericScrape(canonical, fallback, 'tiktok', true) : null);
    if (!title && !author && !thumbnailUrl && !page) return fallback;
    return {
      ...fallback,
      title: title || page?.title || fallback.title,
      description: cleanText(oembed?.description ?? '', 1200) || page?.description || fallback.description,
      author: author || page?.author || fallback.author,
      thumbnailUrl: thumbnailUrl ?? page?.thumbnailUrl,
      durationMinutes: page?.durationMinutes ?? secondsToMinutes(oembed?.duration),
      source: 'tiktok',
    };
  }

  private async handleInstagram(url: string): Promise<ScrapedMetadata> {
    const direct = instagramPost(url);
    const sharedPage = direct ? null : await this.fetchPage(url);
    const post = direct ?? (sharedPage ? instagramPost(sharedPage.url) : undefined);
    const isReel = post && post.type !== 'p';
    const typeLabel = isReel ? 'reel' : 'post';
    const fallback = buildFallbackMetadata(url, {
      title: post?.author ? `Instagram ${typeLabel} by @${post.author}` : `Instagram ${typeLabel}`,
      description: 'Post on Instagram',
      faviconUrl: 'https://www.instagram.com/favicon.ico',
      siteName: 'Instagram',
      author: post?.author,
      resourceType: isReel ? 'video' : 'article',
    });

    const page = sharedPage
      ? this.pageMetadata(sharedPage, fallback, 'instagram', true)
      : post ? await this.genericScrape(post.url, fallback, 'instagram', true) : null;
    if (!post || (page?.thumbnailUrl && page.title !== fallback.title)) return page ?? fallback;

    const embed = await this.fetchPage(`${post.url}embed/captioned/`);
    if (!embed?.html || !matchesDomain(hostOf(embed.url), 'instagram.com') || /\/accounts\/login(?:\/|$)/i.test(new URL(embed.url).pathname)) {
      return page ?? fallback;
    }
    const parsed = this.pageMetadata(embed, fallback, 'instagram', true);
    const htmlUsername =
      embed.html.match(/"owner":\s*\{\s*"username":"([^"]+)"/)?.[1] ??
      embed.html.match(/"username":"([A-Za-z0-9._]+)"/)?.[1];
    const caption = embed.html.match(/"edge_media_to_caption":\{"edges":\[\{"node":\{"text":"((?:[^"\\]|\\.)*)"/)?.[1]
      ?? embed.html.match(/"caption":"((?:[^"\\]|\\.)*)"/)?.[1];
    const image = embed.html.match(/"display_url":"([^"]+)"/)?.[1]?.replace(/\\u0026/g, '&').replace(/\\\//g, '/');
    const thumbnailUrl = page?.thumbnailUrl ?? resolveHttpUrl(image) ?? parsed?.thumbnailUrl;
    if (!page && !parsed && !htmlUsername && !caption && !thumbnailUrl) return fallback;

    const author = page?.author ?? htmlUsername ?? parsed?.author ?? post.author;
    const titledPage = page?.title === fallback.title ? undefined : page?.title;
    const titledEmbed = parsed?.title === fallback.title ? undefined : parsed?.title;
    return {
      ...fallback,
      title: titledPage ?? titledEmbed ?? (author ? `Instagram ${typeLabel} by @${author}` : fallback.title),
      description: (page?.description !== fallback.description ? page?.description : undefined)
        ?? (caption ? cleanText(caption.replace(/\\n/g, ' ').replace(/\\"/g, '"').replace(/\\u0026/g, '&'), 1200) : undefined)
        ?? parsed?.description ?? fallback.description,
      thumbnailUrl,
      author,
      source: 'instagram',
    };
  }

  private async handleTwitter(url: string): Promise<ScrapedMetadata> {
    const handle = url.match(/(?:x|twitter)\.com\/([A-Za-z0-9_]+)\/status\/\d+/i)?.[1];
    const fallback = buildFallbackMetadata(url, {
      title: handle ? `Post by @${handle} on X` : 'Post on X',
      description: '',
      faviconUrl: 'https://abs.twimg.com/favicon.ico',
      siteName: 'X',
      author: handle,
      resourceType: 'thread',
    });
    const oembed = await this.get<OEmbedPayload>(
      `https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}`,
    );
    if (oembed && (oembed.html || oembed.author_name)) {
      const tweet = parseTweetEmbed(oembed);
      return {
        url,
        title: cleanText(tweet.title ?? fallback.title, 300),
        description: cleanText(tweet.description ?? '', 1200),
        thumbnailUrl: resolveHttpUrl(oembed.thumbnail_url),
        faviconUrl: fallback.faviconUrl,
        siteName: 'X',
        author: cleanText(tweet.author ?? handle ?? '', 160) || undefined,
        resourceType: 'thread',
        source: 'twitter',
      };
    }
    return (await this.genericScrape(url, fallback, 'twitter', true)) ?? fallback;
  }

  private async handleGitHub(url: string): Promise<ScrapedMetadata> {
    let owner = '';
    let repo = '';
    let gistId = '';
    try {
      const parsed = new URL(url);
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (parsed.hostname.toLowerCase() === 'gist.github.com') {
        gistId = segments[segments.length - 1] ?? '';
      } else if (segments.length >= 2) {
        const reserved = ['settings', 'features', 'explore', 'login', 'signup', 'marketplace', 'topics', 'collections', 'sponsors', 'orgs', 'notifications', 'search'];
        if (!reserved.includes(segments[0].toLowerCase())) {
          owner = segments[0];
          repo = segments[1].replace(/\.git$/, '');
        }
      }
    } catch {
      // ignore malformed URLs
    }

    const fallback = buildFallbackMetadata(url, {
      title: owner && repo ? `${owner}/${repo}` : gistId ? `GitHub Gist · ${gistId}` : 'GitHub',
      description: 'Code on GitHub',
      faviconUrl: 'https://github.com/favicon.ico',
      siteName: 'GitHub',
      resourceType: 'code',
    });

    if (owner && repo) {
      const data = await this.get<{
        full_name?: string;
        description?: string | null;
        language?: string | null;
        stargazers_count?: number;
        owner?: { login?: string; avatar_url?: string };
      }>(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
        headers: { ...API_HEADERS, Accept: 'application/vnd.github+json' },
      });
      if (data?.full_name || data?.description) {
        const fullName = data.full_name ?? `${owner}/${repo}`;
        const metaBits = [
          data.language,
          typeof data.stargazers_count === 'number' ? `★ ${data.stargazers_count.toLocaleString('en-US')}` : undefined,
        ].filter(Boolean);
        return {
          url,
          title: cleanText(fullName, 300),
          description: cleanText(
            [data.description, ...metaBits].filter(Boolean).join(' · ') ||
              'GitHub repository',
            1200,
          ),
          thumbnailUrl: `https://opengraph.githubassets.com/1/${fullName}`,
          faviconUrl: fallback.faviconUrl,
          siteName: 'GitHub',
          author: data.owner?.login ?? owner,
          resourceType: 'code',
          source: 'github',
        };
      }
    }

    if (gistId) {
      const data = await this.get<{
        description?: string | null;
        owner?: { login?: string; avatar_url?: string };
        files?: Record<string, unknown>;
      }>(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
        headers: { ...API_HEADERS, Accept: 'application/vnd.github+json' },
      });
      if (data) {
        const fileCount = Object.keys(data.files ?? {}).length;
        return {
          url,
          title: data.description ? cleanText(data.description, 300) : `GitHub Gist · ${gistId}`,
          description: data.description ? `GitHub Gist${fileCount ? ` · ${fileCount} file${fileCount === 1 ? '' : 's'}` : ''}` : 'GitHub Gist',
          faviconUrl: fallback.faviconUrl,
          siteName: 'GitHub',
          author: data.owner?.login,
          resourceType: 'code',
          source: 'github',
        };
      }
    }

    return (await this.genericScrape(url, fallback, 'github', true)) ?? fallback;
  }

  private async handleOpenLibrary(url: string, isbn: string): Promise<ScrapedMetadata | null> {
    try {
      const response = await axios.get('https://openlibrary.org/api/books', {
        params: { bibkeys: `ISBN:${isbn}`, format: 'json', jscmd: 'data' },
        timeout: 5000,
      });
      const book = response.data?.[`ISBN:${isbn}`];
      if (!book) return null;
      const description =
        typeof book.description === 'string' ? book.description : (book.description?.value ?? '');
      const authors = Array.isArray(book.authors)
        ? book.authors.map((author: { name?: string }) => author.name).filter(Boolean).join(', ')
        : '';
      const subjects = Array.isArray(book.subjects)
        ? book.subjects.slice(0, 4).map((subject: { name?: string }) => subject?.name).filter(Boolean).join(', ')
        : '';
      return {
        url,
        title: [book.title, book.subtitle].filter(Boolean).join(': ') || 'Untitled book',
        description: description || [authors, subjects].filter(Boolean).join(' · '),
        thumbnailUrl: book.cover?.large ?? book.cover?.medium ?? book.cover?.small,
        faviconUrl: 'https://openlibrary.org/favicon.ico',
        siteName: 'Open Library',
        author: authors || undefined,
        resourceType: 'book',
        source: 'openlibrary',
      };
    } catch (error) {
      this.logger.debug(
        `Open Library API failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return null;
    }
  }

  private async handleGoogleBooks(url: string, isbn?: string): Promise<ScrapedMetadata | null> {
    try {
      const volumeId = (() => {
        try {
          return new URL(url).searchParams.get('id');
        } catch {
          return null;
        }
      })();
      const endpoint = !isbn && volumeId
        ? `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(volumeId)}`
        : 'https://www.googleapis.com/books/v1/volumes';
      const params: Record<string, string> = {};
      if (isbn) params.q = `isbn:${isbn}`;
      if (process.env.GOOGLE_BOOKS_API_KEY?.trim()) params.key = process.env.GOOGLE_BOOKS_API_KEY.trim();
      const response = await axios.get(endpoint, { params, timeout: 5000 });
      const volume = isbn ? response.data?.items?.[0]?.volumeInfo : response.data?.volumeInfo;
      if (!volume) return null;
      const authors = Array.isArray(volume.authors) ? volume.authors.join(', ') : '';
      const categories = Array.isArray(volume.categories) ? volume.categories.slice(0, 3).join(', ') : '';
      return {
        url,
        title: [volume.title, volume.subtitle].filter(Boolean).join(': ') || 'Untitled book',
        description: volume.description || [authors, categories].filter(Boolean).join(' · '),
        thumbnailUrl:
          volume.imageLinks?.large ??
          volume.imageLinks?.medium ??
          volume.imageLinks?.thumbnail ??
          volume.imageLinks?.smallThumbnail,
        faviconUrl: 'https://books.google.com/favicon.ico',
        siteName: 'Google Books',
        author: authors || undefined,
        resourceType: 'book',
        source: 'googlebooks',
      };
    } catch (error) {
      this.logger.debug(
        `Google Books API failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return null;
    }
  }
}
