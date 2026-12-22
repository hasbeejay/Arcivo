import { catalogCategory, netflixId, streamingProvider } from './catalog.js';
import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import {
  buildFallbackMetadata,
  cleanText,
  durationToMinutes,
  extractIsbn,
  extractYouTubeId,
  faviconForUrl,
  inferResourceTypeFromUrl,
  isKnownRichProvider,
  resolveHttpUrl,
  secondsToMinutes,
  type PageMetadataHints,
  type ScrapedMetadata,
  type ScrapedResourceType,
  type ScrapedSource,
} from './metadata.utils.js';
import {
  parseHtmlMetadata,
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

const API_TIMEOUT = 4500;
const PAGE_TIMEOUT = 6500;
const MAX_HTML_BYTES = 2_000_000;
const CACHE_TTL_MS = 10 * 60 * 1000;

interface FetchOptions {
  headers?: Record<string, string>;
  timeout?: number;
  maxContentLength?: number;
}

interface ScrapeOptions {
  bypassCache?: boolean;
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

@Injectable()
export class ScraperService {
  private readonly logger = new Logger(ScraperService.name);
  private readonly cache = new Map<string, { value: ScrapedMetadata; expiresAt: number }>();

  async scrapeUrl(url: string, options: ScrapeOptions = {}): Promise<ScrapedMetadata> {
    const normalized = resolveHttpUrl(url) ?? url.trim();
    if (!/^https?:\/\//i.test(normalized)) {
      return buildFallbackMetadata(normalized);
    }

    const cacheable = process.env.NODE_ENV !== 'test' && !options.bypassCache;
    if (cacheable) {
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
      this.cache.set(normalized, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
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
    if (host.includes('youtube.com') || host.includes('youtu.be')) return this.handleYouTube(url);
    if (host.includes('spotify.com')) return this.handleSpotify(url);
    if (host.includes('soundcloud.com')) return this.handleSoundCloud(url);
    if (host.includes('vimeo.com')) return this.handleVimeo(url);
    if (host.includes('tiktok.com')) return this.handleTikTok(url);
    if (host.includes('instagram.com')) return this.handleInstagram(url);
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

  private genericScrape(
    url: string,
    fallback: ScrapedMetadata,
    sourceOverride?: ScrapedSource,
    lockType = false,
  ): Promise<ScrapedMetadata | null> {
    return this.scrapeGenericHtml(url, fallback, sourceOverride, lockType);
  }

  private async scrapeGenericHtml(
    url: string,
    fallback: ScrapedMetadata,
    sourceOverride?: ScrapedSource,
    lockType = false,
  ): Promise<ScrapedMetadata | null> {
    try {
      const response = await axios.get<string>(url, {
        headers: BROWSER_HEADERS,
        timeout: PAGE_TIMEOUT,
        maxRedirects: 5,
        maxContentLength: MAX_HTML_BYTES,
        responseType: 'text',
      });
      if (typeof response.data !== 'string' || !response.data.trim()) return null;
      const finalUrl = finalResponseUrl(response, url);
      if (/^image\/(jpeg|webp|avif|gif|png)\b/i.test(String(response.headers?.['content-type'] ?? ''))) {
        return { ...fallback, thumbnailUrl: finalUrl, source: 'page' };
      }
      const original = new URL(url);
      const provider = streamingProvider(original);
      if (provider && /\/(?:login|signin|sign-in|signup|auth)(?:\/|$)/i.test(new URL(finalUrl).pathname)) return null;
      const parsed = parseHtmlMetadata(response.data, finalUrl);
      const catalog = catalogCategory(original);
      if (catalog && (!parsed.resourceType || ['article', 'video','music'].includes(parsed.resourceType))) {
        parsed.resourceType = catalog;
      }
      const inferred = inferResourceTypeFromUrl(finalUrl);
      const resourceType: ScrapedResourceType = lockType
        ? fallback.resourceType
        : (parsed.resourceType ??
          (inferred === 'general' ? 'article' : inferred));
      const source: ScrapedSource =
        sourceOverride ??
        (parsed.usedOpenGraph ? 'opengraph' : parsed.usedJsonLd ? 'jsonld' : 'page');

      return {
        url,
        title: cleanText(parsed.title ?? fallback.title, 300) || fallback.title,
        description: cleanText(parsed.description ?? fallback.description, 1200),
        thumbnailUrl: parsed.thumbnailUrl ?? fallback.thumbnailUrl,
        faviconUrl: parsed.faviconUrl ?? fallback.faviconUrl ?? faviconForUrl(url),
        siteName: provider ?? parsed.siteName ?? fallback.siteName,
        author: parsed.author ?? fallback.author,
        resourceType,
        source,
        durationMinutes: parsed.durationMinutes ?? fallback.durationMinutes,
      };
    } catch (error) {
      this.logger.debug(
        `Page metadata fetch failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return null;
    }
  }

  private async handleUniversal(url: string): Promise<ScrapedMetadata> {
    const fallback = buildFallbackMetadata(url);
    return (await this.genericScrape(url, fallback)) ?? fallback;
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

    const oembed = await this.get<OEmbedPayload>(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`,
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

    return (await this.genericScrape(url, fallback, 'youtube', true)) ?? fallback;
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
    const handle = url.match(/@([A-Za-z0-9._-]+)/)?.[1];
    const fallback = buildFallbackMetadata(url, {
      title: handle ? `TikTok by @${handle}` : 'TikTok video',
      description: 'Short video on TikTok',
      faviconUrl: 'https://www.tiktok.com/favicon.ico',
      siteName: 'TikTok',
      author: handle,
      resourceType: 'video',
    });
    const oembed = await this.get<OEmbedPayload>(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`,
    );
    if (oembed?.title && (oembed.author_name || oembed.thumbnail_url)) {
      return {
        url,
        title: cleanText(oembed.title, 300),
        description: cleanText(`TikTok video by ${oembed.author_name ?? `@${handle ?? 'creator'}`}`, 1200),
        thumbnailUrl: resolveHttpUrl(oembed.thumbnail_url),
        faviconUrl: fallback.faviconUrl,
        siteName: 'TikTok',
        author: oembed.author_name ? cleanText(oembed.author_name, 160) : handle,
        resourceType: 'video',
        source: 'tiktok',
      };
    }
    const page = await this.genericScrape(url, fallback, 'tiktok', true);
    if (page && page.source !== 'fallback' && page.title !== fallback.title) return page;
    return buildFallbackMetadata(url, { ...fallback, source: 'fallback' });
  }

  private async handleInstagram(url: string): Promise<ScrapedMetadata> {
    let pathType = 'p';
    let shortcode: string | undefined;
    let username: string | undefined;
    try {
      const parsed = new URL(url);
      const segments = parsed.pathname.split('/').filter(Boolean);
      const kindIndex = segments.findIndex((segment) => ['p', 'reel', 'reels', 'tv'].includes(segment));
      if (kindIndex >= 0) {
        if (kindIndex > 0) username = segments[kindIndex - 1];
        pathType = segments[kindIndex] === 'reels' ? 'reel' : segments[kindIndex];
        shortcode = segments[kindIndex + 1];
      }
    } catch {
      // fall through to URL-only fallback
    }
    const typeLabel = pathType === 'p' ? 'post' : 'reel';
    const resourceType: ScrapedResourceType = pathType === 'p' ? 'article' : 'video';
    const fallback = buildFallbackMetadata(url, {
      title: username ? `Instagram ${typeLabel} by @${username}` : shortcode ? `Instagram ${typeLabel} · ${shortcode}` : 'Instagram post',
      description: username ? `Instagram ${typeLabel} from @${username}` : 'Post on Instagram',
      faviconUrl: 'https://www.instagram.com/favicon.ico',
      siteName: 'Instagram',
      author: username,
      resourceType,
    });

    if (!shortcode) return (await this.genericScrape(url, fallback, 'instagram', true)) ?? fallback;

    const embedUrl = `https://www.instagram.com/${pathType}/${shortcode}/embed/captioned/`;
    const embedHtml = await this.get<string>(embedUrl, {
      headers: { ...BROWSER_HEADERS, Accept: 'text/html' },
      timeout: PAGE_TIMEOUT,
    });
    if (embedHtml) {
      const parsed = parseHtmlMetadata(embedHtml, embedUrl);
      const htmlUsername =
        embedHtml.match(/"owner":\{"username":"([^"]+)"/)?.[1] ??
        embedHtml.match(/"username":"([A-Za-z0-9._]+)"/)?.[1];
      const captionMatch =
        embedHtml.match(/"edge_media_to_caption":\{"edges":\[\{"node":\{"text":"((?:[^"\\]|\\.)*)"/)?.[1] ??
        embedHtml.match(/"caption":"((?:[^"\\]|\\.)*)"/)?.[1];
      const imageMatch =
        embedHtml.match(/"display_url":"([^"]+)"/)?.[1]?.replace(/\\u0026/g, '&').replace(/\\\//g, '/');
      const title = parsed.title && parsed.title.toLowerCase() !== 'instagram' ? parsed.title : undefined;
      const author = htmlUsername ?? parsed.author ?? username;
      const description = captionMatch
        ? cleanText(
            captionMatch
              .replace(/\\n/g, ' ')
              .replace(/\\"/g, '"')
              .replace(/\\u0026/g, '&'),
            1200,
          )
        : parsed.description;
      const thumbnailUrl = resolveHttpUrl(imageMatch) ?? parsed.thumbnailUrl;
      if (title || description || thumbnailUrl || htmlUsername) {
        return {
          url,
          title: cleanText(title ?? (author ? `Instagram ${typeLabel} by @${author}` : fallback.title), 300),
          description: cleanText(description ?? fallback.description, 1200),
          thumbnailUrl,
          faviconUrl: fallback.faviconUrl,
          siteName: 'Instagram',
          author,
          resourceType,
          source: 'instagram',
        };
      }
    }
    return fallback;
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
