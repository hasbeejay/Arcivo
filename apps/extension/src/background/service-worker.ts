// Arcivo Extension Service Worker (Manifest V3)
// Handles one-click quick saves, context menus, notifications, offline retries,
// workspace sync, toolbar badge counts and omnibox search.

import {
  ApiError,
  createNote,
  previewResource,
  queryResources,
  saveResource,
} from '../lib/api';
import { EXTENSION_VERSION } from '../lib/config';
import {
  hostLabel,
  isValidHttpUrl,
  normalizeUrlInput,
  pickPageMetadata,
  sameUrl,
  urlKey,
} from '../lib/metadata';
import {
  clearSession,
  enqueuePendingSave,
  loadPendingSaves,
  loadSession,
  loadSettings,
  removePendingSave,
  updatePendingSave,
} from '../lib/storage';
import type {
  ExtensionSettings,
  LibraryResource,
  PageMetadata,
  RetryPendingResult,
  SaveResourceInput,
  SaveResultSummary,
  StoredSession,
} from '../lib/types';

const RETRY_ALARM = 'arcivo-retry-pending';
const NOTIFICATION_TARGETS_KEY = 'arcivo.notificationTargets';
const MAX_BULK_TABS = 60;

interface QuickSaveOutcome {
  ok: boolean;
  status: 'saved' | 'duplicate' | 'queued' | 'error' | 'signed-out';
  message?: string;
  resource?: LibraryResource;
}

interface TabContextPayload {
  metadata?: PageMetadata;
  selection?: string;
}

/* -------------------------------------------------------------------------- */
/* Small helpers                                                              */
/* -------------------------------------------------------------------------- */

function workspaceAuthUrl(workspaceUrl: string): string {
  try {
    return new URL('/auth', workspaceUrl).href;
  } catch {
    return workspaceUrl;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

async function openSignIn(workspaceUrl: string) {
  try {
    const action = chrome.action as typeof chrome.action & { openPopup?: () => Promise<void> };
    if (action.openPopup) {
      await action.openPopup();
      return;
    }
  } catch {
    // Fall back to opening the workspace auth page.
  }
  try {
    await chrome.tabs.create({ url: workspaceAuthUrl(workspaceUrl) });
  } catch {
    // Ignore tab creation failures.
  }
}

async function sendTabToast(tabId: number | undefined, message: string, tone = 'success') {
  if (tabId === undefined) return;
  try {
    await chrome.tabs.sendMessage(tabId, { action: 'SHOW_TOAST', message, tone });
  } catch {
    // The active tab may not be an http(s) page or may have loaded before the extension.
  }
}

async function readTabContext(tabId: number | undefined): Promise<TabContextPayload> {
  if (tabId === undefined) return {};
  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      action: 'GET_PAGE_CONTEXT',
    })) as { metadata?: unknown; selection?: unknown } | undefined;
    if (response && typeof response === 'object') {
      const metadata = pickPageMetadata(response.metadata ?? response);
      const selection =
        typeof response.selection === 'string'
          ? response.selection.replace(/\s+/g, ' ').trim().slice(0, 4000)
          : '';
      if (metadata || selection) {
        return { ...(metadata ? { metadata } : {}), ...(selection ? { selection } : {}) };
      }
    }
  } catch {
    // Fall back to the metadata-only bridge below.
  }
  try {
    const legacy = await chrome.tabs.sendMessage(tabId, { action: 'GET_DOM_METADATA' });
    const metadata = pickPageMetadata(legacy);
    return metadata ? { metadata } : {};
  } catch {
    return {};
  }
}

/* -------------------------------------------------------------------------- */
/* Notifications                                                              */
/* -------------------------------------------------------------------------- */

async function showNotification(title: string, message: string, targetUrl?: string) {
  try {
    const settings = await loadSettings();
    if (!settings.notifications) return;
    const id = `arcivo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title,
      message,
      priority: 2,
    });
    if (targetUrl) {
      const stored = await chrome.storage.local.get(NOTIFICATION_TARGETS_KEY);
      const map =
        (stored[NOTIFICATION_TARGETS_KEY] as Record<string, string> | undefined) ?? {};
      map[id] = targetUrl;
      const recent = Object.entries(map).slice(-10);
      await chrome.storage.local.set({
        [NOTIFICATION_TARGETS_KEY]: Object.fromEntries(recent),
      });
    }
  } catch {
    // Notifications are optional polish and must never block archiving.
  }
}

chrome.notifications?.onClicked.addListener((notificationId) => {
  void (async () => {
    let target = '';
    try {
      const stored = await chrome.storage.local.get(NOTIFICATION_TARGETS_KEY);
      const map =
        (stored[NOTIFICATION_TARGETS_KEY] as Record<string, string> | undefined) ?? {};
      target = map[notificationId] ?? '';
      if (target) {
        delete map[notificationId];
        await chrome.storage.local.set({ [NOTIFICATION_TARGETS_KEY]: map });
      }
    } catch {
      // Ignore storage read errors.
    }
    if (!target) {
      const settings = await loadSettings();
      target = settings.workspaceUrl;
    }
    try {
      await chrome.tabs.create({ url: target });
    } catch {
      // Ignore invalid target URLs.
    }
    try {
      await chrome.notifications.clear(notificationId);
    } catch {
      // Ignore.
    }
  })();
});

/* -------------------------------------------------------------------------- */
/* Workspace sync & badge                                                     */
/* -------------------------------------------------------------------------- */

async function notifyWorkspaceTabs() {
  try {
    const settings = await loadSettings();
    const workspace = new URL(settings.workspaceUrl);
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab.id || !tab.url) continue;
      let page: URL;
      try {
        page = new URL(tab.url);
      } catch {
        continue;
      }
      if (page.origin !== workspace.origin) continue;
      const basePath = workspace.pathname.replace(/\/+$/, '') || '/';
      const pagePath = page.pathname.replace(/\/+$/, '') || '/';
      const onWorkspace =
        basePath === '/' ||
        pagePath === basePath ||
        pagePath.startsWith(`${basePath}/`) ||
        // The workspace route may be served at /app with client-side routes.
        (basePath === '/app' && pagePath === '/app');
      if (!onWorkspace) continue;
      void chrome.tabs.sendMessage(tab.id, { action: 'ARCHIVE_SAVED' }).catch(() => undefined);
    }
  } catch {
    // Workspace sync is best-effort.
  }
}

async function setBadge(text: string, color?: string) {
  try {
    await chrome.action.setBadgeText({ text });
    if (color) {
      await chrome.action.setBadgeBackgroundColor({ color });
      const action = chrome.action as typeof chrome.action & {
        setBadgeTextColor?: (details: { color: string }) => Promise<void>;
      };
      if (action.setBadgeTextColor) await action.setBadgeTextColor({ color: '#FFFFFF' });
    }
  } catch {
    // Badge APIs can be unavailable in tests.
  }
}

async function refreshBadge() {
  const settings = await loadSettings();
  const session = await loadSession();
  if (!settings.showBadge || !session) {
    await setBadge('');
    return;
  }
  try {
    const resources = await queryResources(session.token, { limit: 200 });
    const count = resources.length;
    await setBadge(count === 0 ? '' : count > 99 ? '99+' : String(count), '#E84A5F');
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      await clearExpiredSession();
      await setBadge('');
    }
  }
}

async function flashSuccessBadge() {
  await setBadge('✓', '#62856D');
  setTimeout(() => {
    void refreshBadge();
  }, 3500);
}

async function clearExpiredSession() {
  await clearSession();
  await setBadge('');
}

/* -------------------------------------------------------------------------- */
/* Saving                                                                     */
/* -------------------------------------------------------------------------- */

async function saveWithFolderFallback(token: string, input: SaveResourceInput) {
  try {
    return await saveResource(token, input);
  } catch (error) {
    // A default folder deleted elsewhere should not block saving.
    if (error instanceof ApiError && error.status === 404 && input.folderId) {
      const { folderId: _removed, ...withoutFolder } = input;
      return await saveResource(token, withoutFolder);
    }
    throw error;
  }
}

function buildQuickSaveInput(
  url: string,
  settings: ExtensionSettings,
  extras: { pageMetadata?: PageMetadata; title?: string; note?: string } = {},
): SaveResourceInput {
  return {
    url,
    ...(extras.pageMetadata ? { pageMetadata: extras.pageMetadata } : {}),
    ...(extras.title?.trim() ? { title: extras.title.trim().slice(0, 300) } : {}),
    ...(extras.note?.trim() ? { note: extras.note.trim() } : {}),
    ...(settings.defaultFolderId ? { folderId: settings.defaultFolderId } : {}),
    ...(settings.defaultTags.length > 0 ? { tags: settings.defaultTags } : {}),
  };
}

async function quickSave(options: {
  url: string;
  pageMetadata?: PageMetadata;
  title?: string;
  note?: string;
  tabId?: number;
}): Promise<QuickSaveOutcome> {
  const url = normalizeUrlInput(options.url);
  const settings = await loadSettings();
  if (!isValidHttpUrl(url)) {
    await showNotification('Arcivo', 'That link is not a valid http(s) URL.', settings.workspaceUrl);
    return { ok: false, status: 'error', message: 'That link is not a valid http(s) URL.' };
  }

  const session = await loadSession();
  if (!session) {
    await showNotification(
      'Sign in to Arcivo',
      'Open the Arcivo extension popup to connect your account.',
      workspaceAuthUrl(settings.workspaceUrl),
    );
    await openSignIn(settings.workspaceUrl);
    return { ok: false, status: 'signed-out', message: 'Sign in to Arcivo first.' };
  }

  const input = buildQuickSaveInput(url, settings, {
    pageMetadata: options.pageMetadata,
    title: options.title,
    note: options.note,
  });

  try {
    const saved = await saveWithFolderFallback(session.token, input);
    const folder = saved.folder?.name ? ` · ${saved.folder.name}` : '';
    await showNotification(
      'Saved to Arcivo',
      `${saved.title}${folder}`,
      saved.url || settings.workspaceUrl,
    );
    if (options.tabId !== undefined) {
      await sendTabToast(options.tabId, `Saved to Arcivo${folder}`);
    }
    await notifyWorkspaceTabs();
    await flashSuccessBadge();
    return { ok: true, status: 'saved', resource: saved };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 0) {
        await enqueuePendingSave(input);
        await ensurePendingAlarm();
        await showNotification(
          'Queued for later',
          'Arcivo is offline. This link will sync automatically.',
          settings.workspaceUrl,
        );
        await sendTabToast(options.tabId, 'Arcivo is offline — queued for later', 'info');
        return { ok: false, status: 'queued', message: error.message };
      }
      if (error.status === 401 || error.status === 403) {
        await clearExpiredSession();
        await showNotification(
          'Session expired',
          'Sign in to Arcivo again to keep saving.',
          workspaceAuthUrl(settings.workspaceUrl),
        );
        return { ok: false, status: 'signed-out', message: 'Session expired. Sign in again.' };
      }
      if (error.status === 409) {
        await showNotification(
          'Already in Arcivo',
          'This link is already saved in your archive.',
          settings.workspaceUrl,
        );
        await sendTabToast(options.tabId, 'Already saved in Arcivo', 'info');
        return { ok: false, status: 'duplicate', message: error.message };
      }
      await showNotification('Could not archive link', error.message, settings.workspaceUrl);
      await sendTabToast(options.tabId, 'Could not archive — try the Arcivo popup', 'error');
      return { ok: false, status: 'error', message: error.message };
    }
    await showNotification('Could not archive link', errorMessage(error), settings.workspaceUrl);
    return { ok: false, status: 'error', message: errorMessage(error) };
  }
}

async function quickSaveTab(tab: chrome.tabs.Tab | undefined) {
  if (!tab?.id || !tab.url || !isValidHttpUrl(tab.url)) {
    await showNotification('Arcivo', 'Open an http(s) page to archive it.');
    return;
  }
  const context = await readTabContext(tab.id);
  await quickSave({ url: tab.url, tabId: tab.id, pageMetadata: context.metadata });
}

async function quickSaveLink(linkUrl: string | undefined, tab: chrome.tabs.Tab | undefined) {
  if (!linkUrl || !isValidHttpUrl(linkUrl)) return;
  let pageMetadata: PageMetadata | undefined;
  if (tab?.id && tab.url && sameUrl(linkUrl, tab.url)) {
    pageMetadata = (await readTabContext(tab.id)).metadata;
  }
  await quickSave({ url: linkUrl, tabId: tab?.id, pageMetadata });
}

async function quickSaveActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  await quickSaveTab(tabs[0]);
}

async function saveSelectionNote(selectionText: string | undefined, tab: chrome.tabs.Tab | undefined) {
  const selection = selectionText?.trim();
  if (!selection || !tab?.url || !isValidHttpUrl(tab.url)) return;
  const settings = await loadSettings();
  const session = await loadSession();
  if (!session) {
    await showNotification(
      'Sign in to Arcivo',
      'Open the Arcivo extension popup to save notes.',
      workspaceAuthUrl(settings.workspaceUrl),
    );
    await openSignIn(settings.workspaceUrl);
    return;
  }

  let resourceId: string | undefined;
  try {
    const context = tab.id ? await readTabContext(tab.id) : {};
    const preview = await previewResource(session.token, tab.url, context.metadata);
    resourceId = preview.duplicate?.id;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      await clearExpiredSession();
      await showNotification(
        'Session expired',
        'Sign in to Arcivo again to save notes.',
        workspaceAuthUrl(settings.workspaceUrl),
      );
      return;
    }
    // Preview is only used to link the note to an existing save.
  }

  const pageTitle = (tab.title || hostLabel(tab.url) || 'Page').replace(/[\r\n]+/g, ' ').trim();
  const title = `Selection from ${pageTitle}`.slice(0, 160);
  const quoted = selection
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n');
  const contentMarkdown = `${quoted}\n\nSource: [${pageTitle.replace(/[[\]]/g, '')}](${tab.url})`.slice(
    0,
    20000,
  );

  try {
    await createNote(session.token, {
      title,
      contentMarkdown,
      ...(resourceId ? { resourceId } : {}),
    });
    await showNotification(
      'Note saved to Arcivo',
      resourceId ? 'Linked to the archived page.' : 'Saved as a standalone note.',
      settings.workspaceUrl,
    );
    await sendTabToast(tab.id, 'Selection saved as an Arcivo note');
    await notifyWorkspaceTabs();
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      await clearExpiredSession();
      return;
    }
    await showNotification(
      'Could not save note',
      error instanceof Error ? error.message : 'Please try again.',
      settings.workspaceUrl,
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Bulk capture & offline retry                                               */
/* -------------------------------------------------------------------------- */

async function saveAllTabs(): Promise<SaveResultSummary> {
  const settings = await loadSettings();
  const session = await loadSession();
  const summary: SaveResultSummary = { saved: 0, duplicates: 0, failed: 0, queued: 0, total: 0 };
  if (!session) {
    summary.error = 'Sign in to Arcivo first.';
    return summary;
  }

  let tabs: chrome.tabs.Tab[] = [];
  try {
    tabs = await chrome.tabs.query({ currentWindow: true });
  } catch {
    summary.error = 'Could not read open tabs.';
    return summary;
  }

  const seen = new Set<string>();
  const candidates = tabs
    .filter((tab) => isValidHttpUrl(tab.url || ''))
    .filter((tab) => {
      const key = urlKey(tab.url || '');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_BULK_TABS);

  for (const tab of candidates) {
    const url = normalizeUrlInput(tab.url || '');
    summary.total += 1;
    const context = tab.id ? await readTabContext(tab.id) : {};
    const input = buildQuickSaveInput(url, settings, { pageMetadata: context.metadata });
    try {
      await saveWithFolderFallback(session.token, input);
      summary.saved += 1;
    } catch (error) {
      if (!(error instanceof ApiError)) {
        summary.failed += 1;
        continue;
      }
      if (error.status === 409) {
        summary.duplicates += 1;
      } else if (error.status === 0) {
        summary.queued += 1;
        await enqueuePendingSave(input);
      } else if (error.status === 401 || error.status === 403) {
        await clearExpiredSession();
        summary.error = 'Session expired. Sign in again.';
        break;
      } else {
        summary.failed += 1;
      }
    }
  }

  if (summary.queued > 0) await ensurePendingAlarm();
  if (summary.saved > 0) {
    const extras = [
      summary.duplicates ? `${summary.duplicates} already saved` : '',
      summary.failed ? `${summary.failed} failed` : '',
      summary.queued ? `${summary.queued} queued offline` : '',
    ].filter(Boolean);
    await showNotification(
      'Archive complete',
      `${summary.saved} link${summary.saved === 1 ? '' : 's'} saved${extras.length ? ` · ${extras.join(' · ')}` : ''}`,
      settings.workspaceUrl,
    );
    await notifyWorkspaceTabs();
    await flashSuccessBadge();
  }
  return summary;
}

async function ensurePendingAlarm() {
  try {
    const pending = await loadPendingSaves();
    if (pending.length > 0) {
      await chrome.alarms.create(RETRY_ALARM, { periodInMinutes: 5 });
    } else {
      await chrome.alarms.clear(RETRY_ALARM);
    }
  } catch {
    // Alarms are best-effort.
  }
}

async function processPendingRetries(): Promise<RetryPendingResult> {
  const pending = await loadPendingSaves();
  const result: RetryPendingResult = {
    attempted: 0,
    saved: 0,
    duplicates: 0,
    dropped: 0,
    remaining: pending.length,
  };
  if (pending.length === 0) return result;

  const session = await loadSession();
  const settings = await loadSettings();
  if (!session) {
    result.error = 'Sign in to Arcivo to sync queued saves.';
    await ensurePendingAlarm();
    return result;
  }

  for (const entry of pending) {
    result.attempted += 1;
    try {
      await saveWithFolderFallback(session.token, entry.input);
      await removePendingSave(entry.id);
      result.saved += 1;
    } catch (error) {
      if (!(error instanceof ApiError)) {
        await updatePendingSave(entry.id, {
          attempts: entry.attempts + 1,
          lastError: errorMessage(error),
        });
        continue;
      }
      if (error.status === 409) {
        await removePendingSave(entry.id);
        result.duplicates += 1;
      } else if (error.status === 0) {
        await updatePendingSave(entry.id, {
          attempts: entry.attempts + 1,
          lastError: error.message,
        });
        // Still offline: keep the rest for the next alarm.
        break;
      } else if (error.status === 401 || error.status === 403) {
        await clearExpiredSession();
        result.error = 'Session expired. Sign in again.';
        break;
      } else if (error.status === 400 || error.status === 404) {
        // Permanently invalid payload — drop so it cannot block the queue.
        await removePendingSave(entry.id);
        result.dropped += 1;
      } else {
        await updatePendingSave(entry.id, {
          attempts: entry.attempts + 1,
          lastError: error.message,
        });
      }
    }
  }

  result.remaining = (await loadPendingSaves()).length;
  await ensurePendingAlarm();

  if (result.saved > 0 || result.dropped > 0) {
    if (result.saved > 0) {
      await showNotification(
        'Queued links synced',
        `${result.saved} queued link${result.saved === 1 ? '' : 's'} saved to Arcivo.`,
        settings.workspaceUrl,
      );
      await notifyWorkspaceTabs();
      await flashSuccessBadge();
    }
  }
  return result;
}

/* -------------------------------------------------------------------------- */
/* Context menus & commands                                                   */
/* -------------------------------------------------------------------------- */

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'arcivo-archive-page',
      title: 'Archive page to Arcivo',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'arcivo-archive-link',
      title: 'Archive link to Arcivo',
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: 'arcivo-archive-image',
      title: 'Archive image link to Arcivo',
      contexts: ['image'],
    });
    chrome.contextMenus.create({
      id: 'arcivo-archive-selection',
      title: 'Save selection as Arcivo note',
      contexts: ['selection'],
    });
  });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void (async () => {
    if (info.menuItemId === 'arcivo-archive-page') {
      await quickSaveTab(tab);
    } else if (info.menuItemId === 'arcivo-archive-link') {
      await quickSaveLink(info.linkUrl, tab);
    } else if (info.menuItemId === 'arcivo-archive-image') {
      await quickSaveLink(info.srcUrl, tab);
    } else if (info.menuItemId === 'arcivo-archive-selection') {
      await saveSelectionNote(info.selectionText, tab);
    }
  })();
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'quick-save-page') {
    void quickSaveActiveTab();
  }
});

/* -------------------------------------------------------------------------- */
/* Omnibox: “arcivo <search or url>”                                          */
/* -------------------------------------------------------------------------- */

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function suggestList(
  text: string,
): Promise<chrome.omnibox.SuggestResult[]> {
  return (async () => {
    const raw = text.trim();
    if (!raw) return [];
    const suggestions: chrome.omnibox.SuggestResult[] = [];
    if (isValidHttpUrl(raw)) {
      const normalized = normalizeUrlInput(raw);
      suggestions.push({
        content: `save:${normalized}`,
        description: `Archive <match>${escapeXml(normalized)}</match> to Arcivo`,
      });
    }
    const session = await loadSession();
    if (!session) {
      if (suggestions.length === 0) {
        suggestions.push({
          content: raw,
          description: 'Sign in to Arcivo to search your archive',
        });
      }
      return suggestions;
    }
    try {
      const results = await queryResources(session.token, { q: raw, limit: 5 });
      for (const item of results) {
        const source = item.siteName || hostLabel(item.url);
        suggestions.push({
          content: `open:${item.url}`,
          description: `<match>${escapeXml(item.title)}</match>${source ? ` — ${escapeXml(source)}` : ''}`,
        });
      }
    } catch {
      // Never block omnibox input on network errors.
    }
    if (suggestions.length === 0) {
      suggestions.push({
        content: raw,
        description: `Search Arcivo for <match>${escapeXml(raw)}</match>`,
      });
    }
    return suggestions;
  })();
}

function openLibraryWindow(query: string) {
  const params = new URLSearchParams({ tab: 'library', full: '1' });
  if (query.trim()) params.set('q', query.trim());
  const url = chrome.runtime.getURL(`popup.html?${params.toString()}`);
  void chrome.windows
    .create({ url, type: 'popup', width: 460, height: 720 })
    .catch(() => chrome.tabs.create({ url }));
}

if (chrome.omnibox) {
  chrome.omnibox.setDefaultSuggestion({
    description: 'Search your Arcivo archive — or paste a link to archive it',
  });
  chrome.omnibox.onInputChanged.addListener((text, suggest) => {
    void suggestList(text)
      .then((suggestions) => suggest(suggestions))
      .catch(() => suggest([]));
  });
  chrome.omnibox.onInputEntered.addListener((text, disposition) => {
    void (async () => {
      const raw = text.trim();
      if (!raw) return;
      if (raw.startsWith('save:')) {
        const url = raw.slice(5);
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        await quickSaveLink(url, tabs[0]);
        return;
      }
      if (raw.startsWith('open:')) {
        const url = raw.slice(5);
        if (!isValidHttpUrl(url)) return;
        if (disposition === 'currentTab') {
          await chrome.tabs.update({ url });
        } else {
          await chrome.tabs.create({ url });
        }
        return;
      }
      if (isValidHttpUrl(raw)) {
        await quickSaveLink(normalizeUrlInput(raw), undefined);
        return;
      }
      openLibraryWindow(raw);
    })();
  });
}

/* -------------------------------------------------------------------------- */
/* Runtime messages                                                           */
/* -------------------------------------------------------------------------- */

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return;

  if (message.type === 'PING') {
    sendResponse({ status: 'PONG', version: EXTENSION_VERSION });
    return true;
  }

  if (message.type === 'DATA_CHANGED' || message.type === 'SETTINGS_CHANGED') {
    void (async () => {
      if (message.type === 'DATA_CHANGED') await notifyWorkspaceTabs();
      await refreshBadge();
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (message.type === 'PENDING_QUEUE_CHANGED') {
    void (async () => {
      await ensurePendingAlarm();
      sendResponse({ ok: true, pending: (await loadPendingSaves()).length });
    })();
    return true;
  }

  if (message.type === 'GET_PENDING_COUNT') {
    void (async () => {
      sendResponse({ pending: (await loadPendingSaves()).length });
    })();
    return true;
  }

  if (message.type === 'RETRY_PENDING') {
    void (async () => {
      try {
        sendResponse(await processPendingRetries());
      } catch (error) {
        sendResponse({ error: errorMessage(error) });
      }
    })();
    return true;
  }

  if (message.type === 'SAVE_ALL_TABS') {
    void (async () => {
      try {
        sendResponse(await saveAllTabs());
      } catch (error) {
        sendResponse({
          saved: 0,
          duplicates: 0,
          failed: 0,
          queued: 0,
          total: 0,
          error: errorMessage(error),
        });
      }
    })();
    return true;
  }

  if (message.type === 'SAVE_RESOURCE' && typeof message.payload?.url === 'string') {
    // Backwards-compatible bridge for older popup builds.
    void (async () => {
      const result = await quickSave({
        url: message.payload.url,
        title: message.payload.title,
        note: message.payload.note,
        pageMetadata: pickPageMetadata(message.payload.pageMetadata),
      });
      sendResponse({ success: result.ok, result, timestamp: new Date().toISOString() });
    })();
    return true;
  }

  return undefined;
});

/* -------------------------------------------------------------------------- */
/* Lifecycle                                                                  */
/* -------------------------------------------------------------------------- */

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
  void refreshBadge();
  void ensurePendingAlarm();
});

chrome.runtime.onStartup.addListener(() => {
  void (async () => {
    await refreshBadge();
    await ensurePendingAlarm();
    const pending = await loadPendingSaves();
    if (pending.length > 0) await processPendingRetries();
  })();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === RETRY_ALARM) {
    void processPendingRetries();
  }
});

// Clean up any stale targets map when the worker boots.
void refreshBadge();
