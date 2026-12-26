/** Build-time defaults. Users can override both from the extension's options page. */
export const DEFAULT_API_BASE = (
  (import.meta.env.VITE_API_URL as string | undefined)?.trim() || 'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

export const DEFAULT_WORKSPACE_URL =
  (import.meta.env.VITE_WEB_URL as string | undefined)?.trim() || 'http://localhost:5173/app';

export const EXTENSION_VERSION = '2.0.0';

/** Normalise an API base URL, defaulting a bare origin to its /api/v1 base path. */
export function normalizeApiBase(value: string): string {
  const raw = value.trim();
  if (!raw) return DEFAULT_API_BASE;
  try {
    const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `http://${raw}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return raw;
    const path = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${path === '' ? '/api/v1' : path}`;
  } catch {
    return raw.replace(/\/+$/, '');
  }
}

/** Normalise a workspace URL such as http://localhost:5173/app. */
export function normalizeWorkspaceUrl(value: string): string {
  const raw = value.trim();
  if (!raw) return DEFAULT_WORKSPACE_URL;
  try {
    const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `http://${raw}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return raw;
    return parsed.href.replace(/\/+$/, '') || parsed.origin;
  } catch {
    return raw;
  }
}

export function originPattern(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `${parsed.protocol}//${parsed.hostname}/*`;
  } catch {
    return null;
  }
}
