import { DEFAULT_API_BASE, DEFAULT_WORKSPACE_URL } from './config';
import type {
  ExtensionSettings,
  ExtensionUser,
  PendingSave,
  SaveResourceInput,
  StoredSession,
} from './types';

const SESSION_KEY = 'arcivo.session';
const SETTINGS_KEY = 'arcivo.settings';
const PENDING_KEY = 'arcivo.pending-saves';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  apiBase: DEFAULT_API_BASE,
  workspaceUrl: DEFAULT_WORKSPACE_URL,
  defaultFolderId: null,
  defaultTags: [],
  showBadge: true,
  notifications: true,
  autoScreenshot: false,
};

function hasChromeLocal(): boolean {
  return typeof chrome !== 'undefined' && !!chrome.storage?.local;
}

function hasChromeSync(): boolean {
  return typeof chrome !== 'undefined' && !!chrome.storage?.sync;
}

function readStorageArea(area: 'local' | 'sync', key: string): Promise<unknown> {
  return new Promise((resolve) => {
    const store = area === 'sync' && hasChromeSync() ? chrome.storage.sync : chrome.storage.local;
    store.get([key], (items) => resolve(items[key]));
  });
}

function writeStorageArea(area: 'local' | 'sync', key: string, value: unknown): Promise<void> {
  return new Promise((resolve) => {
    const store = area === 'sync' && hasChromeSync() ? chrome.storage.sync : chrome.storage.local;
    store.set({ [key]: value }, () => resolve());
  });
}

function removeStorageArea(area: 'local' | 'sync', key: string): Promise<void> {
  return new Promise((resolve) => {
    const store = area === 'sync' && hasChromeSync() ? chrome.storage.sync : chrome.storage.local;
    store.remove(key, () => resolve());
  });
}

async function readRaw(key: string, area: 'local' | 'sync' = 'local'): Promise<unknown> {
  if (area === 'local' ? hasChromeLocal() : hasChromeSync() || hasChromeLocal()) {
    return readStorageArea(area === 'sync' && !hasChromeSync() ? 'local' : area, key);
  }
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function writeRaw(key: string, value: unknown, area: 'local' | 'sync' = 'local'): Promise<void> {
  if (area === 'local' ? hasChromeLocal() : hasChromeSync() || hasChromeLocal()) {
    return writeStorageArea(area === 'sync' && !hasChromeSync() ? 'local' : area, key, value);
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be unavailable in private browsing; callers keep in-memory state.
  }
}

async function removeRaw(key: string, area: 'local' | 'sync' = 'local'): Promise<void> {
  if (area === 'local' ? hasChromeLocal() : hasChromeSync() || hasChromeLocal()) {
    return removeStorageArea(area === 'sync' && !hasChromeSync() ? 'local' : area, key);
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}

export function hasExtensionStorage(): boolean {
  return hasChromeLocal();
}

/* -------------------------------------------------------------------------- */
/* Session                                                                    */
/* -------------------------------------------------------------------------- */

export async function loadSession(): Promise<StoredSession | null> {
  const raw = await readRaw(SESSION_KEY, 'local');
  if (!raw || typeof raw !== 'object') return null;

  const session = raw as Partial<StoredSession>;
  if (typeof session.token !== 'string' || !session.token || typeof session.expiresAt !== 'number') {
    await clearSession();
    return null;
  }
  if (session.expiresAt <= Date.now()) {
    await clearSession();
    return null;
  }
  return session as StoredSession;
}

export async function saveSession(session: StoredSession): Promise<void> {
  await writeRaw(SESSION_KEY, session, 'local');
}

export async function clearSession(): Promise<void> {
  await removeRaw(SESSION_KEY, 'local');
}

export async function saveUserToSession(user: ExtensionUser): Promise<void> {
  const session = await loadSession();
  if (!session) return;
  await saveSession({ ...session, user });
}

/* -------------------------------------------------------------------------- */
/* Settings                                                                   */
/* -------------------------------------------------------------------------- */

function sanitizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const tag = entry.trim().toLowerCase().slice(0, 30);
    if (tag) seen.add(tag);
    if (seen.size >= 10) break;
  }
  return [...seen];
}

function sanitizeSettings(raw: unknown): ExtensionSettings {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    apiBase:
      typeof record.apiBase === 'string' && /^https?:\/\//i.test(record.apiBase.trim())
        ? record.apiBase.trim().replace(/\/+$/, '')
        : DEFAULT_SETTINGS.apiBase,
    workspaceUrl:
      typeof record.workspaceUrl === 'string' && /^https?:\/\//i.test(record.workspaceUrl.trim())
        ? record.workspaceUrl.trim().replace(/\/+$/, '')
        : DEFAULT_SETTINGS.workspaceUrl,
    defaultFolderId:
      typeof record.defaultFolderId === 'string' && record.defaultFolderId.trim()
        ? record.defaultFolderId
        : null,
    defaultTags: sanitizeTags(record.defaultTags),
    showBadge: typeof record.showBadge === 'boolean' ? record.showBadge : DEFAULT_SETTINGS.showBadge,
    notifications:
      typeof record.notifications === 'boolean' ? record.notifications : DEFAULT_SETTINGS.notifications,
    autoScreenshot:
      typeof record.autoScreenshot === 'boolean' ? record.autoScreenshot : DEFAULT_SETTINGS.autoScreenshot,
  };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const raw = await readRaw(SETTINGS_KEY, 'sync');
  return sanitizeSettings(raw);
}

export async function saveSettings(patch: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
  const current = await loadSettings();
  const next = sanitizeSettings({ ...current, ...patch });
  await writeRaw(SETTINGS_KEY, next, 'sync');
  return next;
}

export async function resetSettings(): Promise<ExtensionSettings> {
  await removeRaw(SETTINGS_KEY, 'sync');
  return DEFAULT_SETTINGS;
}

/* -------------------------------------------------------------------------- */
/* Offline pending saves                                                      */
/* -------------------------------------------------------------------------- */

export async function loadPendingSaves(): Promise<PendingSave[]> {
  const raw = await readRaw(PENDING_KEY, 'local');
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (entry): entry is PendingSave =>
      Boolean(entry) &&
      typeof entry === 'object' &&
      typeof (entry as PendingSave).id === 'string' &&
      typeof (entry as PendingSave).input?.url === 'string',
  );
}

async function writePendingSaves(items: PendingSave[]): Promise<void> {
  await writeRaw(PENDING_KEY, items.slice(0, 100), 'local');
}

export async function enqueuePendingSave(input: SaveResourceInput): Promise<PendingSave> {
  const items = await loadPendingSaves();
  const existing = items.find((item) => item.input.url === input.url);
  if (existing) return existing;
  const entry: PendingSave = {
    id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    input,
    createdAt: Date.now(),
    attempts: 0,
  };
  await writePendingSaves([...items, entry]);
  return entry;
}

export async function updatePendingSave(id: string, patch: Partial<PendingSave>): Promise<void> {
  const items = await loadPendingSaves();
  await writePendingSaves(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
}

export async function removePendingSave(id: string): Promise<void> {
  const items = await loadPendingSaves();
  await writePendingSaves(items.filter((item) => item.id !== id));
}

export async function clearPendingSaves(): Promise<void> {
  await removeRaw(PENDING_KEY, 'local');
}
