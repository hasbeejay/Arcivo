import { schemaCategory } from './catalog.js';
import * as cheerio from 'cheerio';
import {
  cleanText,
  durationToMinutes,
  matchesDomain,
  resolveHttpUrl,
  secondsToMinutes,
  type ParsedPageMetadata,
  type ScrapedResourceType,
} from './metadata.utils.js';

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : null;
}

function firstString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = firstString(entry);
      if (found) return found;
    }
    return undefined;
  }
  const obj = asObject(value);
  if (obj) {
    return firstString(obj.name) ?? firstString(obj.headline) ?? firstString(obj.url) ?? firstString(obj['@id']);
  }
  return undefined;
}

function imageFromJsonLd(value: unknown, baseUrl: string): string | undefined {
  if (typeof value === 'string') return resolveHttpUrl(value, baseUrl);
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = imageFromJsonLd(entry, baseUrl);
      if (found) return found;
    }
    return undefined;
  }
  const obj = asObject(value);
  if (!obj) return undefined;
  return (
    resolveHttpUrl(firstString(obj.url), baseUrl) ??
    resolveHttpUrl(firstString(obj.contentUrl), baseUrl) ??
    imageFromJsonLd(obj['@id'], baseUrl)
  );
}

function collectJsonLdNodes(value: unknown, out: JsonObject[]): void {
  if (Array.isArray(value)) {
    for (const entry of value) collectJsonLdNodes(entry, out);
    return;
  }
  const obj = asObject(value);
  if (!obj) return;
  if (obj.mainEntity) collectJsonLdNodes(obj.mainEntity, out);
  if (obj['@graph']) collectJsonLdNodes(obj['@graph'], out);
  if (obj['@type']) out.push(obj);
}

const LD_TYPE_MAP: Record<string, ScrapedResourceType> = {
  videoobject: 'video',
  musicrecording: 'music',
  musicalbum: 'music',
  musicplaylist: 'music',
  audiobook: 'book',
  audioobject: 'music',
  book: 'book',
  scholaryarticle: 'paper',
  scholarlyarticle: 'paper',
  medicalscholarlyarticle: 'paper',
  softwareSourcecode: 'code',
  softwaresourcecode: 'code',
  discussionforumposting: 'thread',
  socialmediaposting: 'thread',
  article: 'article',
  newsarticle: 'article',
  blogposting: 'article',
  report: 'article',
  techarticle: 'article',
};

function mapLdType(type: unknown): ScrapedResourceType | undefined {
  const values = Array.isArray(type) ? type : [type];
  let matched: ScrapedResourceType | undefined;
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const key = value.replace(/^https?:\/\/schema\.org\//i, '').toLowerCase();
    const specific = schemaCategory(key);
    if (specific) return specific;
    if (Object.prototype.hasOwnProperty.call(LD_TYPE_MAP,key)) matched = LD_TYPE_MAP[key];
  }
  return matched;
}

function parseJsonLdDuration(value: unknown): number | undefined {
  if (typeof value === 'number') return secondsToMinutes(value);
  if (typeof value === 'string') {
    return value.trim().startsWith('P') ? durationToMinutes(value) : secondsToMinutes(value);
  }
  const obj = asObject(value);
  return obj ? parseJsonLdDuration(asObject(obj.duration) ?? obj['@value']) : undefined;
}

function parseJsonLdMetadata(html: string, baseUrl: string): ParsedPageMetadata {
  const $ = cheerio.load(html);
  let best: { score: number; data: ParsedPageMetadata } | null = null;
  const usedTypes = new Set<string>();

  $('script[type="application/ld+json"]').each((_, element) => {
    const raw = $(element).text().trim();
    if (!raw) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    const nodes: JsonObject[] = [];
    collectJsonLdNodes(parsed, nodes);
    for (const node of nodes) {
      const typeValues = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
      const typeNames = typeValues.filter((entry): entry is string => typeof entry === 'string');
      if (!typeNames.length) continue;
      const lowerTypes = typeNames.map((entry) => entry.toLowerCase());
      if (
        lowerTypes.some((entry) =>
          /(breadcrumblist|website|organization|person|searchaction|listitem|itemlist)/.test(entry),
        )
      ) {
        continue;
      }

      const title = firstString(node.headline) ?? firstString(node.name);
      const description = firstString(node.description) ?? firstString(node.abstract);
      const image = imageFromJsonLd(node.image, baseUrl) ?? imageFromJsonLd(node.thumbnailUrl, baseUrl);
      const author =
        firstString(node.author) ??
        firstString(node.creator) ??
        firstString(node.director) ??
        firstString(node.byArtist) ??
        firstString(node.actor);
      const publisher = firstString(node.publisher);
      const durationMinutes = parseJsonLdDuration(node.duration);
      const resourceType = mapLdType(node['@type']);
      if (!title && !(resourceType && image)) continue;
      const data: ParsedPageMetadata = {
        title: title ? cleanText(title, 300) : undefined,
        description: description ? cleanText(description, 1200) : undefined,
        thumbnailUrl: image,
        author: author ? cleanText(author, 160) : undefined,
        siteName: publisher ? cleanText(publisher, 120) : undefined,
        resourceType,
        durationMinutes,
        usedJsonLd: true,
      };
      let score = 1;
      if (resourceType && ['movie','series','episode','podcast','game','course','recipe','product','event'].includes(resourceType)) score += 9;
      if (resourceType === 'video' || resourceType === 'music' || resourceType === 'book') score += 3;
      if (description) score += 2;
      if (image) score += 1;
      if (author) score += 1;
      if (durationMinutes) score += 1;
      if (publisher) score += 1;
      if (!best || score > best.score) best = { score, data };
      typeNames.forEach((entry) => usedTypes.add(entry));
    }
  });

  if (!best) return {};
  return (best as { score: number; data: ParsedPageMetadata }).data;
}

function parseTikTokPublicPost($: cheerio.CheerioAPI, baseUrl: string): ParsedPageMetadata | null {
  const url = new URL(baseUrl);
  const id = url.pathname.match(/\/(?:video|photo)\/(\d+)(?:\/|$)/)?.[1];
  if (!id || !matchesDomain(url.hostname, 'tiktok.com')) return null;

  const script = $('script#__UNIVERSAL_DATA_FOR_REHYDRATION__').first().text();
  if (!script) return null;
  try {
    const root = asObject(JSON.parse(script));
    const detail = asObject(asObject(root?.__DEFAULT_SCOPE__)?.['webapp.video-detail']);
    const item = asObject(asObject(detail?.itemInfo)?.itemStruct);
    if (detail?.statusCode !== 0 || item?.id !== id) return null;

    const video = asObject(item.video);
    const author = asObject(item.author);
    const images = asObject(item.imagePost)?.images;
    const firstPhoto = Array.isArray(images) ? asObject(images[0]) : null;
    const caption = firstString(item.desc);
    return {
      title: caption ? cleanText(caption, 300) : undefined,
      description: caption ? cleanText(caption, 1200) : undefined,
      author: firstString(author?.nickname) ?? firstString(author?.uniqueId),
      thumbnailUrl: imageFromJsonLd(video?.cover, baseUrl)
        ?? imageFromJsonLd(video?.originCover, baseUrl)
        ?? imageFromJsonLd(asObject(firstPhoto?.imageURL ?? firstPhoto?.displayImage)?.urlList, baseUrl),
      durationMinutes: parseJsonLdDuration(video?.duration),
    };
  } catch {
    return null;
  }
}

/** Parse Open Graph, Twitter cards, JSON-LD and standard head tags. */
export function parseHtmlMetadata(html: string, baseUrl: string): ParsedPageMetadata {
  const $ = cheerio.load(html);
  const meta = (...keys: string[]): string | undefined => {
    for (const key of keys) {
      const content =
        $(`meta[property="${key}"]`).first().attr('content') ??
        $(`meta[name="${key}"]`).first().attr('content') ??
        $(`meta[itemprop="${key}"]`).first().attr('content');
      if (content && content.trim()) return content.trim();
    }
    return undefined;
  };

  const ogKeys = ['og:title', 'og:description', 'og:image', 'og:site_name', 'og:type'];
  const usedOpenGraph = ogKeys.some((key) => Boolean(meta(key)));
  const jsonLd = parseJsonLdMetadata(html, baseUrl);
  const tiktok = parseTikTokPublicPost($, baseUrl);

  const ogType = meta('og:type')?.toLowerCase();
  const twitterCard = meta('twitter:card')?.toLowerCase();
  let typeFromMeta: ScrapedResourceType | undefined;
  const specific = schemaCategory(ogType ?? '');
  if (specific) typeFromMeta = specific;
  else if (ogType?.startsWith('video')) typeFromMeta = 'video';
  else if (ogType?.startsWith('music')) typeFromMeta = 'music';
  else if (ogType?.startsWith('book')) typeFromMeta = 'book';
  else if (ogType?.startsWith('article')) typeFromMeta = 'article';
  else if (twitterCard === 'player') typeFromMeta = 'video';

  const title = cleanText(
    tiktok?.title ?? meta('og:title', 'twitter:title', 'title') ?? firstString(jsonLd.title) ?? $('title').first().text(),
    300,
  );
  const description = cleanText(
    tiktok?.description ?? meta('og:description', 'twitter:description', 'description') ?? firstString(jsonLd.description) ?? '',
    1200,
  );

  const base = resolveHttpUrl($('base[href]').first().attr('href'), baseUrl) ?? baseUrl;
  const candidates = [
    tiktok?.thumbnailUrl,
    ...['og:image:secure_url', 'og:image:url', 'og:image', 'twitter:image', 'twitter:image:src', 'image', 'thumbnailUrl']
      .flatMap(key => $('meta[property="' + key + '"],meta[name="' + key + '"],meta[itemprop="' + key + '"]')
        .map((_, el) => $(el).attr('content') ?? '').get()),
    jsonLd.thumbnailUrl,
    $('link[rel="image_src"],link[itemprop="image"],link[itemprop="thumbnailUrl"]').first().attr('href'),
    $('video[poster]').first().attr('poster'),
  ];
  // Prefer editorial images over navigation, tracking pixels and author portraits.
  $('article img, main img, figure img, img[itemprop="image"], img[fetchpriority="high"]').slice(0, 32).each((_, el) => {
    const img = $(el);
    if (img.closest('nav, footer, aside, [hidden], [aria-hidden="true"]').length) return;
    const width = parseInt(img.attr('width') ?? '', 10);
    const height = parseInt(img.attr('height') ?? '', 10);
    if (width < 160 || height < 90 || /avatar|logo|icon|badge|pixel|sprite/i.test(img.attr('class') ?? '')) return;
    const srcset = img.attr('data-srcset') ?? img.attr('srcset');
    const sources = srcset?.split(',').map(part => part.trim().split(/\s+/))
      .sort((a, b) => parseFloat(b[1]) - parseFloat(a[1])) ?? [];
    candidates.push(img.attr('data-src'), img.attr('data-original'), sources[0]?.[0], img.attr('src'));
  });
  const thumbnailUrl = candidates.map(value => resolveHttpUrl(value, base))
    .find(url => url && !/(?:^|[\/_.-])(?:logo|favicon|avatar|pixel|placeholder|spacer|sprite)(?:[\/_.-]|$)/i.test(new URL(url).pathname));

  const faviconHref =
    $('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]')
      .first()
      .attr('href') ?? $('link[rel]')
      .filter((_, element) => /(^|\s)icon(\s|$)/i.test($(element).attr('rel') ?? ''))
      .first()
      .attr('href');
  const faviconUrl = resolveHttpUrl(faviconHref, baseUrl);

  const siteName = cleanText(
    meta('og:site_name', 'application-name') ?? firstString(jsonLd.siteName) ?? '',
    120,
  );
  const author = cleanText(
    tiktok?.author ?? meta('article:author', 'author', 'twitter:creator') ?? firstString(jsonLd.author) ?? '',
    160,
  );
  const durationCandidate = meta('music:duration', 'video:duration', 'og:video:duration', 'duration');
  const durationMinutes = tiktok?.durationMinutes ?? jsonLd.durationMinutes ?? secondsToMinutes(durationCandidate);

  const usedJsonLd = Boolean(jsonLd.usedJsonLd);
  return {
    title: title || undefined,
    description: description || undefined,
    thumbnailUrl,
    faviconUrl,
    siteName: siteName || undefined,
    author: author || undefined,
    resourceType: specific && (!jsonLd.resourceType || ['article','video'].includes(jsonLd.resourceType)) ? specific : jsonLd.resourceType ?? typeFromMeta,
    durationMinutes,
    usedOpenGraph,
    usedJsonLd,
  };
}

export interface SpotifyEmbedInfo {
  title?: string;
  author?: string;
  thumbnailUrl?: string;
  durationMinutes?: number;
  entityType?: string;
}

/** Parse Spotify's embed page `__NEXT_DATA__` payload for track details. */
export function parseSpotifyEmbed(html: string, _url: string): SpotifyEmbedInfo {
  const match = html.match(
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
  );
  if (!match) return {};
  let data: unknown;
  try {
    data = JSON.parse(match[1]);
  } catch {
    return {};
  }

  let entity: JsonObject | null = null;
  const visit = (value: unknown, depth: number): void => {
    if (entity || depth > 8 || !value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    const obj = value as JsonObject;
    if (
      (typeof obj.duration === 'number' || typeof obj.name === 'string' || typeof obj.title === 'string') &&
      (obj.uri || obj.type || obj.id)
    ) {
      entity = obj;
      return;
    }
    for (const child of Object.values(obj)) visit(child, depth + 1);
  };

  const root = asObject(data);
  const pageProps = asObject(asObject(root?.props)?.pageProps);
  const state = asObject(pageProps?.state);
  const directData = asObject(state?.data);
  const directEntity = asObject(directData?.entity);
  if (directEntity) entity = directEntity;
  if (!entity) visit(data, 0);

  const found = entity as JsonObject | null;
  if (!found) return {};
  const title = firstString(found.title) ?? firstString(found.name);
  const artists = Array.isArray(found.artists)
    ? found.artists
        .map((artist) => firstString(asObject(artist)?.name))
        .filter((name): name is string => Boolean(name))
        .join(', ')
    : firstString(found.subtitle) ?? firstString(found.publisher);
  const durationMs = typeof found.duration === 'number' ? found.duration : undefined;
  const cover = asObject(found.coverArt);
  const coverSources = Array.isArray(cover?.sources) ? cover.sources : [];
  const imageFromEntity =
    firstString(asObject(coverSources[0])?.url) ??
    firstString(asObject(found.visualIdentity)?.image) ??
    firstString(found.image);
  const imageMatch = html.match(/https:\/\/i\.scdn\.co\/image\/[a-zA-Z0-9]+/);

  return {
    title: title ? cleanText(title, 300) : undefined,
    author: artists ? cleanText(artists, 160) : undefined,
    thumbnailUrl: resolveHttpUrl(imageFromEntity ?? imageMatch?.[0]),
    durationMinutes: durationMs ? secondsToMinutes(durationMs / 1000) : undefined,
    entityType: firstString(found.type),
  };
}

export interface OEmbedPayload {
  title?: string;
  author_name?: string;
  author_url?: string;
  provider_name?: string;
  thumbnail_url?: string;
  description?: string;
  duration?: number;
  type?: string;
  html?: string;
  url?: string;
}

export function parseMediumFeed(xml: string, articleId: string, baseUrl: string): ParsedPageMetadata | null {
  const $ = cheerio.load(xml, { xml: true });
  const item = $('item').filter((_, node) => $(node).children('guid,link').toArray().some(field => {
    const url = resolveHttpUrl($(field).text(), baseUrl);
    const lastSegment = url && new URL(url).pathname.split('/').filter(Boolean).at(-1);
    return lastSegment === articleId || Boolean(lastSegment && lastSegment.endsWith(`-${articleId}`));
  })).first();
  if (!item.length) return null;

  const description = cheerio.load(item.children('description').text(), {}, false);
  const content = cheerio.load(item.children('content\\:encoded').text(), {}, false);
  return {
    title: cleanText(item.children('title').text(), 300) || undefined,
    description: cleanText(description.text().trim() || content('p').first().text(), 260) || undefined,
    thumbnailUrl: resolveHttpUrl(item.children('media\\:thumbnail').attr('url')
      ?? item.children('media\\:content[medium="image"]').attr('url')
      ?? content('figure img').first().attr('src')
      ?? description('figure img, img').first().attr('src'), baseUrl),
    author: cleanText(item.children('dc\\:creator').text(), 160) || undefined,
  };
}

export interface TweetEmbedInfo {
  title?: string;
  description?: string;
  author?: string;
}

function findTweetAuthor(html: string): string | undefined {
  const handle = html.match(/\(@([A-Za-z0-9_]+)\)/)?.[1];
  return handle;
}

/** Parse X/Twitter oEmbed payload (blockquote HTML). */
export function parseTweetEmbed(payload: Partial<OEmbedPayload>): TweetEmbedInfo {
  const author = payload.author_name?.trim() || findTweetAuthor(payload.html ?? '');
  const rawHtml = payload.html ?? '';
  if (!rawHtml) {
    return { author, title: author ? `${author} on X` : undefined };
  }
  const $ = cheerio.load(rawHtml);
  const paragraph = $('p').first();
  paragraph.find('a').each((_, element) => {
    const link = $(element);
    const text = link.text().trim();
    const href = link.attr('href') ?? '';
    if (
      /pic\.(twitter|x)\.com/i.test(href) ||
      /(twitter|x)\.com\/[^/]+\/status\//i.test(href) ||
      /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(text)
    ) {
      link.remove();
    }
  });
  const description = cleanText(
    paragraph.text().replace(/\s*[—–-]\s*$/, '').replace(/\s+/g, ' '),
    1200,
  );
  const title = description
    ? description.length > 120
      ? `${description.slice(0, 117).trimEnd()}…`
      : description
    : author
      ? `${author} on X`
      : undefined;
  return {
    title,
    description: description || undefined,
    author,
  };
}

export function parseOEmbedText(html: string): string | undefined {
  const $ = cheerio.load(html);
  return cleanText($('body').text(), 800) || undefined;
}
