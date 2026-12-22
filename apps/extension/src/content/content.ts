// Arcivo Content Script: extracts rich DOM metadata directly from the active page.

function metaContent(...names: string[]): string {
  for (const name of names) {
    const element =
      document.querySelector(`meta[property="${name}"]`) ||
      document.querySelector(`meta[name="${name}"]`) ||
      document.querySelector(`meta[itemprop="${name}"]`);
    const content = element?.getAttribute('content')?.trim();
    if (content) return content;
  }
  return '';
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function absoluteUrl(value: string): string {
  if (!value) return '';
  try {
    const resolved = new URL(value, window.location.href);
    return resolved.protocol === 'http:' || resolved.protocol === 'https:' ? resolved.href : '';
  } catch {
    return '';
  }
}

function firstText(value: unknown): string {
  if (typeof value === 'string') return clean(value);
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = firstText(entry);
      if (found) return found;
    }
    return '';
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return firstText(record.name) || firstText(record.headline) || firstText(record.url);
  }
  return '';
}

function firstImage(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = firstImage(entry);
      if (found) return found;
    }
    return '';
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return firstImage(record.url) || firstImage(record.contentUrl);
  }
  return '';
}

function extractJsonLd(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    const visit = (value: unknown, depth: number) => {
      if (!value || depth > 6 || typeof value !== 'object') return;
      if (Array.isArray(value)) {
        value.forEach((entry) => visit(entry, depth + 1));
        return;
      }
      const record = value as Record<string, unknown>;
      if (record.mainEntity) visit(record.mainEntity, depth + 1);
      if (record['@graph']) visit(record['@graph'], depth + 1);
      const type = Array.isArray(record['@type'])
        ? record['@type'].join(' ')
        : typeof record['@type'] === 'string'
          ? record['@type']
          : '';
      const specific = type.split(/\s+/).find(value =>
        /^(?:https?:\/\/schema\.org\/)?(?:movie|tvseries|tvseason|tvepisode|podcastseries|podcastepisode|podcastseason|videogame|course|product|place|event|recipe|softwareapplication|mobileapplication|restaurant|hotel)$/i.test(value));
      if (specific && !out.schemaType) {
        for (const key of Object.keys(out)) delete out[key];
        out.schemaType = specific;
      }
      if (specific || /videoobject|musicrecording|book|article|newsarticle|blogposting|socialmediaposting|discussionforumposting/i.test(type)) {
        const title = firstText(record.headline) || firstText(record.name);
        if (title && !out.title) out.title = title;
        const description = firstText(record.description);
        if (description && !out.description) out.description = description;
        const image = firstImage(record.image ?? record.thumbnailUrl);
        if (image && !out.thumbnailUrl) out.thumbnailUrl = image;
        const author = firstText(record.author) || firstText(record.creator) || firstText(record.director);
        if (author && !out.author) out.author = author;
        const publisher = firstText(record.publisher);
        if (publisher && !out.siteName) out.siteName = publisher;
      }
    };
    scripts.forEach((script) => {
      try {
        if ((script.textContent?.length ?? 0) > 500_000) return;
        visit(JSON.parse(script.textContent || ''), 0);
      } catch {
        // Ignore malformed JSON-LD blocks.
      }
    });
  } catch {
    // Ignore extraction failures on restricted pages.
  }
  return out;
}

function extractPageMetadata() {
  const jsonLd = extractJsonLd();
  const title =
    metaContent('og:title', 'twitter:title') ||
    jsonLd.title ||
    clean(document.title) ||
    '';
  const description =
    metaContent('og:description', 'twitter:description', 'description') ||
    jsonLd.description ||
    '';
  const image =
    metaContent('og:image:secure_url', 'og:image:url', 'og:image', 'twitter:image', 'twitter:image:src') ||
    jsonLd.thumbnailUrl ||
    document.querySelector<HTMLVideoElement>('video[poster]')?.poster ||
    document.querySelector<HTMLLinkElement>('link[rel="image_src"]')?.href ||
    Array.from(document.querySelectorAll<HTMLImageElement>('article img, main img, figure img, img[itemprop="image"]'))
      .filter(img => img.naturalWidth >= 240 && img.naturalHeight >= 120 &&
        !img.closest('nav,aside,footer,[hidden]') && !/avatar|logo|pixel|placeholder/i.test(img.currentSrc))
      .find(img => img.getBoundingClientRect().width >= 160)?.currentSrc ||
    '';
  const faviconHref =
    (document.querySelector('link[rel="icon"]') as HTMLLinkElement | null)?.href ||
    (document.querySelector('link[rel="shortcut icon"]') as HTMLLinkElement | null)?.href ||
    (document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null)?.href ||
    '';
  const siteName =
    metaContent('og:site_name', 'application-name') ||
    jsonLd.siteName ||
    window.location.hostname.replace(/^www\./, '');
  const author =
    metaContent('article:author', 'author', 'twitter:creator') ||
    jsonLd.author ||
    '';

  return {
    schemaType: jsonLd.schemaType || metaContent('og:type'),
    title: title.slice(0, 300),
    description: description.slice(0, 1200),
    thumbnailUrl: absoluteUrl(image),
    faviconUrl: absoluteUrl(faviconHref),
    siteName: siteName.slice(0, 120),
    author: author.slice(0, 160),
    url: window.location.href,
  };
}

// Respond to popup queries.
chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === 'ARCHIVE_SAVED') {
    window.dispatchEvent(new Event('arcivo:saved'));
    sendResponse(true);
    return;
  }
  if (request.action === 'GET_DOM_METADATA') {
    try {
      sendResponse(extractPageMetadata());
    } catch {
      sendResponse({});
    }
  }
});
