import { pickPageMetadata } from './metadata';
import type { PageMetadata } from './types';

export interface ActiveTabInfo {
  id?: number;
  title: string;
  url: string;
  favIconUrl?: string;
}

export interface TabContext {
  metadata?: PageMetadata;
  selection?: string;
}

export function hasChromeTabs(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.tabs?.query);
}

export async function getActiveTabInfo(): Promise<ActiveTabInfo> {
  if (!hasChromeTabs()) {
    return {
      title: 'Building Better APIs — Practical REST Design',
      url: 'https://example.dev/article/building-better-apis',
    };
  }
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab) return { title: '', url: '' };
    return {
      id: tab.id,
      title: tab.title || 'Untitled page',
      url: tab.url || '',
      favIconUrl: tab.favIconUrl,
    };
  } catch {
    return { title: '', url: '' };
  }
}

export async function getTabContext(tabId: number | undefined): Promise<TabContext> {
  if (tabId === undefined || typeof chrome === 'undefined' || !chrome.tabs?.sendMessage) return {};
  try {
    const response = (await chrome.tabs.sendMessage(tabId, { action: 'GET_PAGE_CONTEXT' })) as
      | { metadata?: unknown; selection?: unknown }
      | undefined;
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
    // Fall through to the metadata-only bridge for tabs loaded before an extension update.
  }
  try {
    const legacy = await chrome.tabs.sendMessage(tabId, { action: 'GET_DOM_METADATA' });
    const metadata = pickPageMetadata(legacy);
    return metadata ? { metadata } : {};
  } catch {
    return {};
  }
}

export async function sendToBackground<T = unknown>(message: Record<string, unknown>): Promise<T | undefined> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return undefined;
  try {
    return (await chrome.runtime.sendMessage(message)) as T;
  } catch {
    return undefined;
  }
}

export function openOptionsPage(): void {
  if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
    void chrome.runtime.openOptionsPage();
    return;
  }
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    window.open(chrome.runtime.getURL('options.html'), '_blank', 'noopener');
    return;
  }
  window.open('/options.html', '_blank', 'noopener');
}

export function openExtensionWindow(params: Record<string, string>): void {
  const search = new URLSearchParams({ full: '1', ...params }).toString();
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL && chrome.windows?.create) {
    const url = chrome.runtime.getURL(`popup.html?${search}`);
    void chrome.windows
      .create({ url, type: 'popup', width: 460, height: 720 })
      .catch(() => chrome.tabs.create({ url }));
    return;
  }
  window.open(`/popup.html?${search}`, '_blank', 'noopener');
}

export function openExternalUrl(url: string): void {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    void chrome.tabs.create({ url });
    return;
  }
  window.open(url, '_blank', 'noopener');
}

export function openShortcutSettings(): void {
  openExternalUrl('chrome://extensions/shortcuts');
}

export function openInPage(url: string): void {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    void chrome.tabs.create({ url });
    return;
  }
  window.open(url, '_blank', 'noopener');
}
