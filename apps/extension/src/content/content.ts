// Arcivo Content Script: extracts rich metadata from the active page, captures
// text selections and renders small in-page toasts for quick saves. Kept
// dependency-free so it stays a single classic content script bundle.

interface PageMetadataPayload {
  schemaType: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  faviconUrl: string;
  siteName: string;
  author: string;
  url: string;
}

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
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return '';
    return resolved.href.length <= 2048 ? resolved.href : '';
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
    return firstImage(record.url) || firstImage(record.contentUrl) || firstImage(record.thumbnailUrl);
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
      const specific = type
        .split(/\s+/)
        .find((entry) =>
          /^(?:https?:\/\/schema\.org\/)?(?:movie|tvseries|tvseason|tvepisode|podcastseries|podcastepisode|podcastseason|videogame|course|product|place|event|recipe|softwareapplication|mobileapplication|restaurant|hotel)$/i.test(
            entry,
          ),
        );
      if (specific && !out.schemaType) {
        for (const key of Object.keys(out)) delete out[key];
        out.schemaType = specific;
      }
      if (
        specific ||
        /videoobject|musicrecording|book|article|newsarticle|blogposting|socialmediaposting|discussionforumposting/i.test(
          type,
        )
      ) {
        const title = firstText(record.headline) || firstText(record.name);
        if (title && !out.title) out.title = title;
        const description = firstText(record.description);
        if (description && !out.description) out.description = description;
        const image = firstImage(record.image ?? record.thumbnailUrl);
        if (image && !out.thumbnailUrl) out.thumbnailUrl = image;
        const author =
          firstText(record.author) || firstText(record.creator) || firstText(record.director);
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

function largestEditorialImage(): string {
  try {
    const candidates = Array.from(
      document.querySelectorAll<HTMLImageElement>(
        'article img, main img, figure img, img[itemprop="image"]',
      ),
    ).filter(
      (img) =>
        img.naturalWidth >= 240 &&
        img.naturalHeight >= 120 &&
        !img.closest('nav,aside,footer,[hidden]') &&
        !/avatar|logo|pixel|placeholder/i.test(img.currentSrc || img.src) &&
        img.getBoundingClientRect().width >= 160,
    );
    let best = '';
    let bestArea = 0;
    for (const img of candidates) {
      const area = img.naturalWidth * img.naturalHeight;
      if (area > bestArea) {
        bestArea = area;
        best = img.currentSrc || img.src;
      }
    }
    return best;
  } catch {
    return '';
  }
}

function extractPageMetadata(): PageMetadataPayload {
  const jsonLd = extractJsonLd();
  const title = metaContent('og:title', 'twitter:title') || jsonLd.title || clean(document.title);
  const description =
    metaContent('og:description', 'twitter:description', 'description') ||
    jsonLd.description ||
    '';
  const image =
    metaContent(
      'og:image:secure_url',
      'og:image:url',
      'og:image',
      'twitter:image',
      'twitter:image:src',
    ) ||
    jsonLd.thumbnailUrl ||
    document.querySelector<HTMLVideoElement>('video[poster]')?.poster ||
    document.querySelector<HTMLLinkElement>('link[rel="image_src"]')?.href ||
    largestEditorialImage();
  const faviconHref =
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href ||
    document.querySelector<HTMLLinkElement>('link[rel="shortcut icon"]')?.href ||
    document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.href ||
    document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon-precomposed"]')?.href ||
    '';
  const siteName =
    metaContent('og:site_name', 'application-name') ||
    jsonLd.siteName ||
    window.location.hostname.replace(/^www\./, '');
  const author =
    metaContent('article:author', 'author', 'twitter:creator') || jsonLd.author || '';

  return {
    schemaType: jsonLd.schemaType || metaContent('og:type'),
    title: clean(title).slice(0, 300),
    description: clean(description).slice(0, 1200),
    thumbnailUrl: absoluteUrl(clean(image)),
    faviconUrl: absoluteUrl(faviconHref),
    siteName: clean(siteName).slice(0, 120),
    author: clean(author).slice(0, 160),
    url: window.location.href,
  };
}

function getSelectionText(): string {
  try {
    return (window.getSelection()?.toString() || '').trim().slice(0, 4000);
  } catch {
    return '';
  }
}

/* --------------------------------- Toasts --------------------------------- */

const TOAST_HOST_ID = 'arcivo-extension-toast-host';

function showToast(message: string, tone: 'success' | 'error' | 'info' = 'success') {
  try {
    document.getElementById(TOAST_HOST_ID)?.remove();
    const host = document.createElement('div');
    host.id = TOAST_HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      .toast {
        position: fixed; right: 22px; bottom: 22px; z-index: 2147483647;
        display: flex; align-items: center; gap: 10px; max-width: min(360px, calc(100vw - 32px));
        padding: 11px 14px 11px 12px; border-radius: 14px;
        background: rgba(20, 27, 30, 0.96); color: #F7F8F8;
        border: 1px solid rgba(255,255,255,0.12);
        box-shadow: 0 20px 50px -18px rgba(0,0,0,0.8), 0 0 0 1px rgba(0,0,0,0.2);
        font: 600 12px/1.4 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        animation: arcivo-in 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      .toast.leave { animation: arcivo-out 220ms ease-in both; }
      .mark {
        width: 26px; height: 26px; border-radius: 9px; flex: 0 0 auto;
        display: grid; place-items: center; font-size: 13px; color: #fff;
        background: linear-gradient(135deg, #E84A5F, #FF847C);
      }
      .success .mark { background: linear-gradient(135deg, #62856D, #96B49E); }
      .error .mark { background: linear-gradient(135deg, #AE2739, #E84A5F); }
      .copy { min-width: 0; }
      .brand { display: block; font-size: 9px; letter-spacing: 0.16em; color: #FFCEAB; text-transform: uppercase; margin-bottom: 1px; }
      .message { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      @keyframes arcivo-in { from { opacity: 0; transform: translateY(12px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
      @keyframes arcivo-out { to { opacity: 0; transform: translateY(8px) scale(0.97); } }
      @media (prefers-reduced-motion: reduce) {
        .toast, .toast.leave { animation: none; }
      }
    `;
    const box = document.createElement('div');
    box.className = `toast ${tone}`;
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.textContent = tone === 'error' ? '!' : tone === 'info' ? 'i' : '✓';
    const copy = document.createElement('span');
    copy.className = 'copy';
    const brand = document.createElement('span');
    brand.className = 'brand';
    brand.textContent = 'Arcivo';
    const text = document.createElement('span');
    text.className = 'message';
    text.textContent = message;
    copy.append(brand, text);
    box.append(mark, copy);
    shadow.append(style, box);
    document.documentElement.appendChild(host);
    window.setTimeout(() => {
      box.classList.add('leave');
      window.setTimeout(() => host.remove(), 240);
    }, 3200);
  } catch {
    // Never let UI polish break page capture.
  }
}

/* ------------------------------ Message bridge ----------------------------- */

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (!request || typeof request !== 'object') return;
  if (request.action === 'ARCHIVE_SAVED') {
    try {
      window.dispatchEvent(new Event('arcivo:saved'));
    } catch {
      // Ignore pages that disallow events.
    }
    sendResponse(true);
    return;
  }
  if (request.action === 'SHOW_TOAST') {
    showToast(String(request.message || 'Saved to Arcivo'), request.tone || 'success');
    sendResponse(true);
    return;
  }
  if (request.action === 'GET_SELECTION') {
    sendResponse({ selection: getSelectionText() });
    return;
  }
  if (request.action === 'GET_PAGE_CONTEXT') {
    try {
      sendResponse({ metadata: extractPageMetadata(), selection: getSelectionText() });
    } catch {
      sendResponse({ metadata: {}, selection: '' });
    }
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
