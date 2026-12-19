import { describe, it, expect, beforeEach, vi } from 'vitest';
import axios from 'axios';
import { ScraperService, extractIsbn, durationToMinutes } from './scraper.service.js';

vi.mock('axios');

const mockedAxios = vi.mocked(axios, true);

describe('ScraperService helpers', () => {
  it('extracts ISBN-13 from a URL path', () => {
    expect(extractIsbn('https://openlibrary.org/books/9780132350884')).toBe('9780132350884');
    expect(extractIsbn('https://openlibrary.org/isbn/978-0-13-235088-4')).toBe('9780132350884');
  });

  it('extracts ISBN-10 from a URL and returns null otherwise', () => {
    expect(extractIsbn('https://www.goodreads.com/book/show/0132350882')).toBe('0132350882');
    expect(extractIsbn('https://example.com/articles/123')).toBeNull();
    expect(extractIsbn('not a url')).toBeNull();
  });

  it('converts ISO-8601 durations to minutes', () => {
    expect(durationToMinutes('PT1H2M3S')).toBe(62);
    expect(durationToMinutes('PT45S')).toBe(1);
    expect(durationToMinutes('PT2M')).toBe(2);
    expect(durationToMinutes(undefined)).toBeUndefined();
    expect(durationToMinutes('garbage')).toBeUndefined();
  });
});

describe('ScraperService', () => {
  let scraperService: ScraperService;

  beforeEach(() => {
    scraperService = new ScraperService();
    mockedAxios.get.mockReset();
    delete process.env.YOUTUBE_API_KEY;
    delete process.env.GOOGLE_BOOKS_API_KEY;
  });

  it('should be defined', () => {
    expect(scraperService).toBeDefined();
  });

  it('should detect YouTube video URLs and return video resource type', async () => {
    const result = await scraperService.scrapeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(result.resourceType).toBe('video');
    expect(result.siteName).toBe('YouTube');
    expect(result.thumbnailUrl).toContain('dQw4w9WgXcQ');
    expect(result.source).toBe('fallback');
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('uses the YouTube Data API when a key is configured', async () => {
    process.env.YOUTUBE_API_KEY = 'test-key';
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        items: [
          {
            snippet: {
              title: 'Async Rust Explained',
              description: 'A talk about runtimes.',
              channelTitle: 'RustConf',
              thumbnails: { high: { url: 'https://i.ytimg.com/high.jpg' } },
            },
            contentDetails: { duration: 'PT1H2M3S' },
          },
        ],
      },
    });

    const result = await scraperService.scrapeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(result.source).toBe('youtube');
    expect(result.title).toBe('Async Rust Explained');
    expect(result.thumbnailUrl).toBe('https://i.ytimg.com/high.jpg');
    expect(result.readingMinutes).toBe(62);
    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://www.googleapis.com/youtube/v3/videos',
      expect.objectContaining({ params: expect.objectContaining({ key: 'test-key' }) }),
    );
  });

  it('resolves books through Open Library first', async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        'ISBN:9780132350884': {
          title: 'Clean Code',
          subtitle: 'A Handbook',
          authors: [{ name: 'Robert C. Martin' }],
          cover: { large: 'https://covers.openlibrary.org/l.jpg' },
        },
      },
    });

    const result = await scraperService.scrapeUrl(
      'https://openlibrary.org/books/9780132350884',
    );
    expect(result.source).toBe('openlibrary');
    expect(result.resourceType).toBe('book');
    expect(result.title).toBe('Clean Code: A Handbook');
    expect(result.description).toContain('Robert C. Martin');
    expect(result.thumbnailUrl).toBe('https://covers.openlibrary.org/l.jpg');
  });

  it('falls back to Google Books when Open Library has no entry', async () => {
    mockedAxios.get
      .mockResolvedValueOnce({ data: {} })
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              volumeInfo: {
                title: 'Refactoring',
                authors: ['Martin Fowler'],
                description: 'Improving the design of existing code.',
                imageLinks: { thumbnail: 'https://books.google.com/thumb.jpg' },
              },
            },
          ],
        },
      });

    const result = await scraperService.scrapeUrl(
      'https://openlibrary.org/search?isbn=9780134757599',
    );
    expect(result.source).toBe('googlebooks');
    expect(result.title).toBe('Refactoring');
    expect(result.thumbnailUrl).toBe('https://books.google.com/thumb.jpg');
  });

  it('scrapes Open Graph metadata from generic pages', async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: `<html><head>
        <meta property="og:title" content="Great Article" />
        <meta property="og:description" content="A useful read." />
        <meta property="og:image" content="https://example.com/og.png" />
      </head></html>`,
    });

    const result = await scraperService.scrapeUrl('https://example.com/great-article');
    expect(result.source).toBe('opengraph');
    expect(result.title).toBe('Great Article');
    expect(result.description).toBe('A useful read.');
    expect(result.thumbnailUrl).toBe('https://example.com/og.png');
    expect(result.faviconUrl).toContain('example.com');
  });

  it('should gracefully handle invalid URLs with fallback metadata', async () => {
    mockedAxios.get.mockRejectedValueOnce(new Error('network down'));

    const result = await scraperService.scrapeUrl('https://non-existent-domain-12345.xyz');
    expect(result.resourceType).toBe('general');
    expect(result.title).toBe('non-existent-domain-12345.xyz');
    expect(result.faviconUrl).toContain('non-existent-domain-12345.xyz');
  });
});
