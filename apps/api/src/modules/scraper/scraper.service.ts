import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import * as cheerio from 'cheerio';

export interface ScrapedMetadata {
  url: string;
  title: string;
  description: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
  siteName?: string;
  resourceType: 'article' | 'video' | 'book' | 'code' | 'general';
  source?: 'opengraph' | 'youtube' | 'openlibrary' | 'googlebooks' | 'fallback';
  readingMinutes?: number;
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

/** Convert an ISO-8601 duration (PT1H2M3S) to rounded reading minutes. */
export function durationToMinutes(duration: string | undefined): number | undefined {
  if (!duration) return undefined;
  const match = duration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return undefined;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  const total = Math.max(1, Math.round(hours * 60 + minutes + seconds / 60));
  return total;
}

@Injectable()
export class ScraperService {
  private readonly logger = new Logger(ScraperService.name);

  async scrapeUrl(url: string): Promise<ScrapedMetadata> {
    const parsedUrl = new URL(url);
    const host = parsedUrl.hostname.toLowerCase();

    // YouTube: YouTube Data API v3 when a key is configured.
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      return this.handleYouTube(url);
    }

    // Bibliographic APIs: Open Library and Google Books.
    const isbn = extractIsbn(url);
    if (isbn && (host.includes('openlibrary.org') || host.includes('books.google') || host.includes('goodreads'))) {
      const fromOpenLibrary = await this.handleOpenLibrary(url, isbn);
      if (fromOpenLibrary) return fromOpenLibrary;
      const fromGoogle = await this.handleGoogleBooks(url, isbn);
      if (fromGoogle) return fromGoogle;
    }
    if (host.includes('books.google')) {
      const fromGoogle = await this.handleGoogleBooks(url);
      if (fromGoogle) return fromGoogle;
    }

    // Default Universal Open Graph Scraper
    return this.handleUniversal(url);
  }

  private async handleYouTube(url: string): Promise<ScrapedMetadata> {
    const videoIdMatch = url.match(/(?:v=|\/shorts\/|\/embed\/|\/live\/|youtu\.be\/)([0-9A-Za-z_-]{11})/);
    const videoId = videoIdMatch ? videoIdMatch[1] : null;
    const fallback: ScrapedMetadata = {
      url,
      title: 'YouTube Video',
      description: 'Saved video resource from YouTube',
      thumbnailUrl: videoId ? `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg` : undefined,
      faviconUrl: 'https://www.youtube.com/s/desktop/favicon.ico',
      siteName: 'YouTube',
      resourceType: 'video',
      source: 'fallback',
    };

    const key = process.env.YOUTUBE_API_KEY?.trim();
    if (!videoId || !key) return fallback;

    try {
      const { data } = await axios.get('https://www.googleapis.com/youtube/v3/videos', {
        params: { part: 'snippet,contentDetails', id: videoId, key },
        timeout: 5000,
      });
      const item = data?.items?.[0];
      if (!item) return fallback;

      const thumbnails = item.snippet?.thumbnails ?? {};
      const thumbnailUrl =
        thumbnails.maxres?.url ?? thumbnails.high?.url ?? thumbnails.medium?.url ?? fallback.thumbnailUrl;

      return {
        url,
        title: item.snippet?.title || fallback.title,
        description: item.snippet?.description || fallback.description,
        thumbnailUrl,
        faviconUrl: fallback.faviconUrl,
        siteName: item.snippet?.channelTitle || 'YouTube',
        resourceType: 'video',
        source: 'youtube',
        readingMinutes: durationToMinutes(item.contentDetails?.duration),
      };
    } catch (error) {
      this.logger.warn(
        `YouTube Data API failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return fallback;
    }
  }

  private async handleOpenLibrary(url: string, isbn: string): Promise<ScrapedMetadata | null> {
    try {
      const { data } = await axios.get('https://openlibrary.org/api/books', {
        params: {
          bibkeys: `ISBN:${isbn}`,
          format: 'json',
          jscmd: 'data',
        },
        timeout: 5000,
      });
      const book = data?.[`ISBN:${isbn}`];
      if (!book) return null;

      const description =
        typeof book.description === 'string'
          ? book.description
          : (book.description?.value ?? '');
      const authors = Array.isArray(book.authors)
        ? book.authors
            .map((author: { name?: string }) => author.name)
            .filter(Boolean)
            .join(', ')
        : '';
      const subjects = Array.isArray(book.subjects)
        ? book.subjects
            .slice(0, 4)
            .map((subject: { name?: string }) => subject?.name)
            .filter(Boolean)
            .join(', ')
        : '';

      return {
        url,
        title: [book.title, book.subtitle].filter(Boolean).join(': ') || 'Untitled book',
        description: description || authors || subjects || '',
        thumbnailUrl: book.cover?.large ?? book.cover?.medium ?? book.cover?.small,
        faviconUrl: 'https://openlibrary.org/favicon.ico',
        siteName: authors ? `Open Library · ${authors}` : 'Open Library',
        resourceType: 'book',
        source: 'openlibrary',
      };
    } catch (error) {
      this.logger.warn(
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
      if (process.env.GOOGLE_BOOKS_API_KEY?.trim()) {
        params.key = process.env.GOOGLE_BOOKS_API_KEY.trim();
      }

      const { data } = await axios.get(endpoint, { params, timeout: 5000 });
      const volume = isbn ? data?.items?.[0]?.volumeInfo : data?.volumeInfo;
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
        siteName: authors ? `Google Books · ${authors}` : 'Google Books',
        resourceType: 'book',
        source: 'googlebooks',
      };
    } catch (error) {
      this.logger.warn(
        `Google Books API failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return null;
    }
  }

  private async handleUniversal(url: string): Promise<ScrapedMetadata> {
    try {
      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 ArcivoArchiver/1.0',
        },
        timeout: 6000,
      });

      const $ = cheerio.load(response.data);

      const title =
        $('meta[property="og:title"]').attr('content') ||
        $('meta[name="twitter:title"]').attr('content') ||
        $('title').text() ||
        'Archived Webpage';

      const description =
        $('meta[property="og:description"]').attr('content') ||
        $('meta[name="twitter:description"]').attr('content') ||
        $('meta[name="description"]').attr('content') ||
        '';

      const thumbnailUrl =
        $('meta[property="og:image"]').attr('content') ||
        $('meta[name="twitter:image"]').attr('content') ||
        undefined;

      const parsed = new URL(url);
      const faviconUrl = `https://www.google.com/s2/favicons?domain=${parsed.hostname}&sz=128`;

      return {
        url,
        title: title.trim(),
        description: description.trim(),
        thumbnailUrl,
        faviconUrl,
        siteName: parsed.hostname.replace(/^www\./, ''),
        resourceType: 'article',
        source: 'opengraph',
      };
    } catch (error) {
      this.logger.warn(
        `Open Graph scrape failed for ${url}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      let hostname = url;
      try {
        hostname = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        // keep raw url
      }

      return {
        url,
        title: hostname,
        description: '',
        faviconUrl: `https://www.google.com/s2/favicons?domain=${hostname}&sz=128`,
        siteName: hostname,
        resourceType: 'general',
        source: 'fallback',
      };
    }
  }
}
