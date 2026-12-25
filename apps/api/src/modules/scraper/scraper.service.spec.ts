import { describe, it, expect, beforeEach, vi } from 'vitest';
import axios from 'axios';
import { Readable } from 'node:stream';
import {
  ScraperService,
  extractIsbn,
  extractYouTubeId,
  durationToMinutes,
  secondsToMinutes,
  inferResourceTypeFromUrl,
  parseHtmlMetadata,
  parseSpotifyEmbed,
  parseTweetEmbed,
} from './scraper.service.js';

vi.mock('axios');

const mockedAxios = vi.mocked(axios, true);

describe('Metadata helpers and parsers', () => {
  it('extracts ISBN-13 and ISBN-10 values from URLs', () => {
    expect(extractIsbn('https://openlibrary.org/books/9780132350884')).toBe('9780132350884');
    expect(extractIsbn('https://openlibrary.org/isbn/978-0-13-235088-4')).toBe('9780132350884');
    expect(extractIsbn('https://www.goodreads.com/book/show/0132350882')).toBe('0132350882');
    expect(extractIsbn('https://example.com/articles/123')).toBeNull();
    expect(extractIsbn('not a url')).toBeNull();
  });

  it('converts ISO-8601 durations and raw seconds to minutes', () => {
    expect(durationToMinutes('PT1H2M3S')).toBe(62);
    expect(durationToMinutes('PT45S')).toBe(1);
    expect(durationToMinutes('PT2M')).toBe(2);
    expect(durationToMinutes(undefined)).toBeUndefined();
    expect(durationToMinutes('garbage')).toBeUndefined();
    expect(secondsToMinutes(213)).toBe(4);
    expect(secondsToMinutes('0')).toBeUndefined();
  });

  it('extracts YouTube ids and infers provider resource types', () => {
    expect(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=10')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(inferResourceTypeFromUrl('https://open.spotify.com/track/123')).toBe('music');
    expect(inferResourceTypeFromUrl('https://www.instagram.com/reel/abc/')).toBe('video');
    expect(inferResourceTypeFromUrl('https://github.com/acme/tool')).toBe('code');
    expect(inferResourceTypeFromUrl('https://example.com/post')).toBe('article');
  });

  it('parses Open Graph metadata with relative URL resolution and author', () => {
    const parsed = parseHtmlMetadata(
      `<html><head>
        <meta property="og:title" content="Granular Sync" />
        <meta property="og:description" content="A practical field guide." />
        <meta property="og:image" content="/images/cover.png" />
        <meta property="og:site_name" content="Field Notes" />
        <meta name="author" content="Ada Lovelace" />
        <meta property="og:type" content="article" />
        <link rel="icon" href="/favicon.ico" />
      </head></html>`,
      'https://notes.example.com/posts/sync',
    );
    expect(parsed.title).toBe('Granular Sync');
    expect(parsed.description).toBe('A practical field guide.');
    expect(parsed.thumbnailUrl).toBe('https://notes.example.com/images/cover.png');
    expect(parsed.faviconUrl).toBe('https://notes.example.com/favicon.ico');
    expect(parsed.author).toBe('Ada Lovelace');
    expect(parsed.resourceType).toBe('article');
    expect(parsed.usedOpenGraph).toBe(true);
  });

  it('uses page artwork without picking navigation, avatars or tracking pixels', () => {
    const page = parseHtmlMetadata(`
      <base href="https://cdn.example.com/article/">
      <meta property="og:image" content="data:image/png;base64,bad">
      <main><img class="avatar" src="user.png"><img width="1" src="track">
      <figure><img srcset="small.jpg 240w, feature.jpg 960w"></figure></main>`, 'https://example.com');
    expect(page.thumbnailUrl).toBe('https://cdn.example.com/article/feature.jpg');
    expect(parseHtmlMetadata('<video poster="/poster.jpg"></video>', 'https://example.com').thumbnailUrl)
      .toBe('https://example.com/poster.jpg');
    expect(parseHtmlMetadata('<main><img src="/logo.png"></main>', 'https://example.com').thumbnailUrl)
      .toBeUndefined();
  });

  it('parses JSON-LD metadata for media items', () => {
    const parsed = parseHtmlMetadata(
      `<html><head><script type="application/ld+json">
        {"@context":"https://schema.org","@type":"MusicRecording","name":"Night Drive",
         "description":"Synthwave single","image":["https://cdn.example.com/art.jpg"],
         "byArtist":{"@type":"MusicGroup","name":"Neon Coast"},"duration":"PT3M42S"}
      </script></head></html>`,
      'https://music.example.com/track/night-drive',
    );
    expect(parsed.title).toBe('Night Drive');
    expect(parsed.author).toBe('Neon Coast');
    expect(parsed.thumbnailUrl).toBe('https://cdn.example.com/art.jpg');
    expect(parsed.resourceType).toBe('music');
    expect(parsed.durationMinutes).toBe(4);
    expect(parsed.usedJsonLd).toBe(true);
  });

  it('parses Spotify embed __NEXT_DATA__ for track metadata', () => {
    const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
      props: {
        pageProps: {
          state: {
            data: {
              entity: {
                type: 'track',
                name: 'Night Drive',
                title: 'Night Drive',
                artists: [{ name: 'Neon Coast' }],
                duration: 213560,
                coverArt: { sources: [{ url: 'https://i.scdn.co/image/abc123' }] },
              },
            },
          },
        },
      },
    })}</script></body></html>`;
    const info = parseSpotifyEmbed(html, 'https://open.spotify.com/track/abc');
    expect(info.title).toBe('Night Drive');
    expect(info.author).toBe('Neon Coast');
    expect(info.durationMinutes).toBe(4);
    expect(info.thumbnailUrl).toBe('https://i.scdn.co/image/abc123');
  });

  it('parses X/Twitter oEmbed blockquote text and author', () => {
    const tweet = parseTweetEmbed({
      author_name: 'jack',
      html: '<blockquote><p>just setting up my twttr <a href="https://x.com/jack/status/20">March 21, 2006</a></p></blockquote>',
    });
    expect(tweet.title).toBe('just setting up my twttr');
    expect(tweet.author).toBe('jack');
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

  it.each([
    ['www.netflix.com/title/123', 'streaming'],
    ['www.primevideo.com/detail/id', 'streaming'],
    ['www.disneyplus.com/series/river', 'series'],
    ['tv.apple.com/us/movie/river/id', 'movie'],
    ['www.hulu.com/episode/123', 'episode'],
    ['www.themoviedb.org/tv/123', 'series'],
    ['open.spotify.com/show/id', 'podcast'],
    ['podcasts.apple.com/show/example', 'podcast'],
    ['store.steampowered.com/app/123', 'game'],
    ['www.coursera.org/learn/analysis', 'course'],
    ['apps.apple.com/app/example', 'app'],
    ['www.etsy.com/listing/123', 'product'],
    ['www.eventbrite.com/e/show', 'event'],
    ['maps.app.goo.gl/abc', 'place'],
    ['example.org/recipes/eggs', 'recipe'],
    ['example.org/notes.pdf', 'document'],
    ['example.org/cat.jpg', 'image'],
    ['example.org/video.mp4', 'video'],
    ['example.org/book.epub', 'book'],
    ['notnetflix.com/title/123', 'article'],
  ])('classifies %s as %s', (path, expected) => {
    expect(inferResourceTypeFromUrl('https://' + path)).toBe(expected);
  });

  it('uses a Netflix public title page for a playback link and prefers the series over its trailer', async () => {
    mockedAxios.get.mockResolvedValueOnce({ data: `
      <meta property="og:type" content="video.other">
      <script type="application/ld+json">{"@graph":[
        {"@type":"VideoObject","name":"Trailer","duration":"PT2M","image":"/trailer.jpg"},
        {"@type":"TVSeries","name":"North","image":"/north.jpg","description":"A story","creator":{"name":"Sam"}}
      ]}</script>` });
    const url = 'https://www.netflix.com/watch/123?trackId=456';
    const result = await scraperService.scrapeUrl(url);
    expect(mockedAxios.get).toHaveBeenCalledWith('https://www.netflix.com/title/123',expect.anything());
    expect(result).toMatchObject({ url, title:'North', author:'Sam', siteName:'Netflix', resourceType:'series',
      thumbnailUrl:'https://www.netflix.com/north.jpg' });
  });

  it('extracts movie runtime, director, art and episode types', () => {
    const result = parseHtmlMetadata(`<script type="application/ld+json">
      {"@type":"Movie","name":"Ocean","image":"/o.jpg","duration":"PT1H45M","director":{"name":"Lee"}}
      </script>`, 'https://example.org');
    expect(result).toMatchObject({resourceType:'movie',author:'Lee',durationMinutes:105,thumbnailUrl:'https://example.org/o.jpg'});
    expect(parseHtmlMetadata('<meta property="og:type" content="video.episode">','https://example.org').resourceType).toBe('episode');
  });

  it('uses YouTube oEmbed when no API key is configured', async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        title: 'Async Rust Explained',
        author_name: 'RustConf',
        thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      },
    });

    const result = await scraperService.scrapeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(result.resourceType).toBe('video');
    expect(result.source).toBe('youtube');
    expect(result.siteName).toBe('YouTube');
    expect(result.title).toBe('Async Rust Explained');
    expect(result.author).toBe('RustConf');
    expect(result.thumbnailUrl).toContain('dQw4w9WgXcQ');
    expect(mockedAxios.get).toHaveBeenCalledTimes(1);
  });

  it('uses the canonical watch page for YouTube embeds and keeps the saved URL', async () => {
    const url = 'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?start=20';
    const watch = 'https://www.youtube.com/watch?v=M7lc1UVf-VE';
    mockedAxios.get.mockRejectedValueOnce(new Error('oEmbed unavailable'))
      .mockResolvedValueOnce({ data: '<meta property="og:title" content="Player API walkthrough">' });

    expect(await scraperService.scrapeUrl(url)).toMatchObject({
      url, title: 'Player API walkthrough', source: 'youtube',
      thumbnailUrl: 'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg',
    });
    expect(mockedAxios.get).toHaveBeenNthCalledWith(1,
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`, expect.anything());
    expect(mockedAxios.get).toHaveBeenNthCalledWith(2, watch, expect.anything());
  });

  it('resolves TikTok share links and uses public artwork when oEmbed only supplies a player', async () => {
    const url = 'https://vm.tiktok.com/share-id/';
    const post = 'https://www.tiktok.com/@creator/video/1234567890123456789';
    mockedAxios.get.mockResolvedValueOnce({
      request: { res: { responseUrl: `${post}?share_app_id=123` } },
      data: '<meta property="og:image" content="https://cdn.example.com/tiktok-cover.jpg">',
    }).mockResolvedValueOnce({ data: { type: 'video', html: '<iframe></iframe>' } });

    expect(await scraperService.scrapeUrl(url)).toMatchObject({
      url, title: 'TikTok by @creator', thumbnailUrl: 'https://cdn.example.com/tiktok-cover.jpg',
      source: 'tiktok', resourceType: 'video',
    });
    expect(mockedAxios.get).toHaveBeenCalledTimes(2);
    expect(mockedAxios.get).toHaveBeenLastCalledWith(`https://www.tiktok.com/oembed?url=${encodeURIComponent(post)}`, expect.anything());
  });

  it('uses the matching TikTok post data when the public page has no Open Graph preview', async () => {
    const url = 'https://www.tiktok.com/@creator/video/1234567890123456789';
    mockedAxios.get.mockResolvedValueOnce({ data: { type: 'video', html: '<iframe></iframe>' } })
      .mockResolvedValueOnce({ data: `<title>TikTok - Make Your Day</title>
        <script type="application/json" id="__UNIVERSAL_DATA_FOR_REHYDRATION__">
          {"__DEFAULT_SCOPE__":{"webapp.video-detail":{"statusCode":0,"itemInfo":{"itemStruct":{
            "id":"1234567890123456789","desc":"A garden tour","author":{"nickname":"Jo"},
            "video":{"cover":"https://cdn.example.com/garden.jpg","duration":72}
          }}}}}
        </script>` });

    expect(await scraperService.scrapeUrl(url)).toMatchObject({
      url, title: 'A garden tour', author: 'Jo', thumbnailUrl: 'https://cdn.example.com/garden.jpg',
      source: 'tiktok', durationMinutes: 1,
    });
  });

  it('uses the public Instagram reel page directly when it supplies preview fields', async () => {
    const url = 'https://www.instagram.com/reel/ReelId/?igsh=share-token';
    mockedAxios.get.mockResolvedValueOnce({ data: `
      <meta property="og:title" content="A reel about plants">
      <meta property="og:image" content="https://cdn.example.com/garden.jpg">` });

    expect(await scraperService.scrapeUrl(url)).toMatchObject({
      url, title: 'A reel about plants', thumbnailUrl: 'https://cdn.example.com/garden.jpg',
      resourceType: 'video', source: 'instagram',
    });
    expect(mockedAxios.get).toHaveBeenCalledExactlyOnceWith('https://www.instagram.com/reel/ReelId/', expect.anything());
  });

  it('recovers Instagram embed artwork when the public page redirects to login', async () => {
    const url = 'https://www.instagram.com/p/PostId/';
    mockedAxios.get.mockResolvedValueOnce({
      request: { res: { responseUrl: 'https://www.instagram.com/accounts/login/' } },
      data: '<title>Login • Instagram</title><meta property="og:image" content="https://cdn.example.com/login.jpg">',
    }).mockResolvedValueOnce({ data: `<script>window.media = {
      "owner":{"username":"creator"},"caption":"Summer garden","display_url":"https://cdn.example.com/garden.jpg"
    };</script>` });

    expect(await scraperService.scrapeUrl(url)).toMatchObject({
      url, title: 'Instagram post by @creator', description: 'Summer garden',
      thumbnailUrl: 'https://cdn.example.com/garden.jpg', source: 'instagram',
    });
  });

  it('retains the preview head from an article whose response exceeds the HTML read limit', async () => {
    const url = 'https://medium.com/@writer/article-id';
    const body = Readable.from([
      Buffer.from('<meta property="og:title" content="Public article"><meta property="og:image" content="https://cdn.example.com/cover.webp"><body>'),
      Buffer.alloc(2_100_000, ' '),
    ]);
    mockedAxios.get.mockResolvedValueOnce({ data: body, headers: { 'content-type': 'text/html' } });

    expect(await scraperService.scrapeUrl(url)).toMatchObject({
      url, title: 'Public article', thumbnailUrl: 'https://cdn.example.com/cover.webp', source: 'opengraph',
    });
    expect(body.destroyed).toBe(true);
  });

  it('previews an exact Medium article through the public author feed when page access is denied', async () => {
    const url = 'https://medium.com/%40writer/new-article-31aa42f3f8a3?source=share';
    mockedAxios.get.mockResolvedValueOnce({ status: 403, data: '<title>Just a moment...</title>' })
      .mockResolvedValueOnce({ status: 200, data: `<rss><channel>
        <item><title>Different article</title><guid>https://medium.com/p/0123456789ab</guid></item>
        <item><title>Garden notes</title><guid>https://medium.com/p/31aa42f3f8a3</guid>
        <dc:creator>Jo</dc:creator><content:encoded><![CDATA[
          <figure><img src="https://cdn.example.com/cover.webp"></figure><p>Notes from a garden.</p>
        ]]></content:encoded></item>
      </channel></rss>` });

    expect(await scraperService.scrapeUrl(url)).toMatchObject({
      url, title: 'Garden notes', description: 'Notes from a garden.', author: 'Jo',
      thumbnailUrl: 'https://cdn.example.com/cover.webp', source: 'medium',
    });
    expect(mockedAxios.get).toHaveBeenLastCalledWith('https://medium.com/feed/@writer', expect.anything());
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
    expect(result.durationMinutes).toBe(62);
    expect(result.author).toBe('RustConf');
    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://www.googleapis.com/youtube/v3/videos',
      expect.objectContaining({ params: expect.objectContaining({ key: 'test-key' }) }),
    );
  });

  it('enriches Spotify tracks from oEmbed and the embed payload', async () => {
    mockedAxios.get.mockImplementation(async (url: string) => {
      if (url.includes('/oembed')) {
        return {
          data: {
            title: 'Night Drive',
            thumbnail_url: 'https://i.scdn.co/image/fallback',
            provider_name: 'Spotify',
          },
        };
      }
      return {
        data: `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
          props: {
            pageProps: {
              state: {
                data: {
                  entity: {
                    type: 'track',
                    title: 'Night Drive',
                    artists: [{ name: 'Neon Coast' }],
                    duration: 200000,
                    coverArt: { sources: [{ url: 'https://i.scdn.co/image/cover' }] },
                  },
                },
              },
            },
          },
        })}</script>`,
      };
    });

    const result = await scraperService.scrapeUrl('https://open.spotify.com/track/abc123');
    expect(result.source).toBe('spotify');
    expect(result.resourceType).toBe('music');
    expect(result.siteName).toBe('Spotify');
    expect(result.author).toBe('Neon Coast');
    expect(result.durationMinutes).toBe(3);
    expect(result.thumbnailUrl).toBe('https://i.scdn.co/image/cover');
  });

  it('enriches GitHub repositories through the API', async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        full_name: 'acme/arcivo',
        description: 'A link archive.',
        language: 'TypeScript',
        stargazers_count: 42,
        owner: { login: 'acme' },
      },
    });

    const result = await scraperService.scrapeUrl('https://github.com/acme/arcivo');
    expect(result.source).toBe('github');
    expect(result.resourceType).toBe('code');
    expect(result.title).toBe('acme/arcivo');
    expect(result.author).toBe('acme');
    expect(result.description).toContain('TypeScript');
    expect(result.thumbnailUrl).toContain('opengraph.githubassets.com/1/acme/arcivo');
  });

  it('parses X posts through oEmbed', async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        author_name: 'jack',
        html: '<blockquote><p>just setting up my twttr <a href="https://x.com/jack/status/20">March 21, 2006</a></p></blockquote>',
      },
    });
    const result = await scraperService.scrapeUrl('https://x.com/jack/status/20');
    expect(result.source).toBe('twitter');
    expect(result.resourceType).toBe('thread');
    expect(result.author).toBe('jack');
    expect(result.title).toBe('just setting up my twttr');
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

    const result = await scraperService.scrapeUrl('https://openlibrary.org/books/9780132350884');
    expect(result.source).toBe('openlibrary');
    expect(result.resourceType).toBe('book');
    expect(result.title).toBe('Clean Code: A Handbook');
    expect(result.description).toContain('Robert C. Martin');
    expect(result.author).toBe('Robert C. Martin');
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
    expect(result.author).toBe('Martin Fowler');
    expect(result.thumbnailUrl).toBe('https://books.google.com/thumb.jpg');
  });

  it('scrapes Open Graph metadata from generic pages', async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: `<html><head>
        <meta property="og:title" content="Great Article" />
        <meta property="og:description" content="A useful read." />
        <meta property="og:image" content="https://example.com/og.png" />
        <meta property="og:site_name" content="Example Journal" />
        <meta name="author" content="Grace Hopper" />
      </head></html>`,
    });

    const result = await scraperService.scrapeUrl('https://example.com/great-article');
    expect(result.source).toBe('opengraph');
    expect(result.title).toBe('Great Article');
    expect(result.description).toBe('A useful read.');
    expect(result.thumbnailUrl).toBe('https://example.com/og.png');
    expect(result.faviconUrl).toContain('example.com');
    expect(result.siteName).toBe('Example Journal');
    expect(result.author).toBe('Grace Hopper');
  });

  it('should gracefully handle invalid URLs with fallback metadata', async () => {
    mockedAxios.get.mockRejectedValueOnce(new Error('network down'));

    const result = await scraperService.scrapeUrl('https://non-existent-domain-12345.xyz');
    expect(result.resourceType).toBe('general');
    expect(result.source).toBe('fallback');
    expect(result.title).toBe('non-existent-domain-12345.xyz');
    expect(result.faviconUrl).toContain('non-existent-domain-12345.xyz');
  });
});
