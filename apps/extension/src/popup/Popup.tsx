import { categories, isWatchable, type Category } from '../../../api/src/modules/scraper/catalog';
import { captureTabPreview } from '../lib/capture';
import { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ExternalLink,
  FileText,
  Folder,
  Globe,
  Link2,
  Loader2,
  LogOut,
  Music2,
  PlayCircle,
  Sparkles,
  Tag,
} from 'lucide-react';
import {
  ApiError,
  fetchCurrentUser,
  fetchFolders,
  previewResource,
  saveResource,
  signIn,
  signOut,
  type ExtensionFolder,
  type PageMetadata,
  type ResourcePreview,
  type SavedResource,
} from '../lib/api';
import {
  durationLabel,
  isValidHttpUrl,
  normalizeUrlInput,
  pickPageMetadata,
  sameUrl,
} from '../lib/metadata';
import { loadSession, saveSession, type StoredSession } from '../lib/storage';
import { LoginView } from './LoginView';

type Status = 'loading' | 'signed-out' | 'signed-in';

const WORKSPACE_URL =
  ((import.meta.env.VITE_WEB_URL as string | undefined)?.trim() || 'http://localhost:5173/app');

async function notifyWorkspaces() {
  const workspace = new URL(WORKSPACE_URL);
  const tabs = await chrome.tabs.query({ url: `${workspace.protocol}//${workspace.hostname}/*` });
  for (const tab of tabs) {
    if (!tab.id || !tab.url) continue;
    const page = new URL(tab.url);
    if (page.origin !== workspace.origin || page.pathname !== workspace.pathname) continue;
    void chrome.tabs.sendMessage(tab.id, { action: 'ARCHIVE_SAVED' }).catch(() => {});
  }
}

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function kindIcon(kind?: string) {
  if (kind === 'music' || kind === 'podcast') return Music2;
  if (kind && isWatchable(kind)) return PlayCircle;
  return FileText;
}

function kindLabel(kind?: string, resourceType?: string): string {
  const value = (kind || resourceType || 'article').toLowerCase();
  if (Object.prototype.hasOwnProperty.call(categories,value)) return categories[value as Category];
  if (value === 'general') return 'Link';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function Popup() {
  const [status, setStatus] = useState<Status>('loading');
  const [session, setSession] = useState<StoredSession | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tabInfo, setTabInfo] = useState<{ id?: number; title: string; url: string; favIconUrl?: string }>({
    title: 'Loading current tab...',
    url: '',
  });
  const [customKind, setCustomKind] = useState<Category | ''>('');
  const [customTitle, setCustomTitle] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [pageHints, setPageHints] = useState<PageMetadata | undefined>(undefined);
  const [preview, setPreview] = useState<ResourcePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [tabPreview, setTabPreview] = useState('');
  const [capturing, setCapturing] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [savedResource, setSavedResource] = useState<SavedResource | null>(null);

  const [folders, setFolders] = useState<ExtensionFolder[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(false);
  const [foldersError, setFoldersError] = useState<string | null>(null);
  const [selectedFolder, setSelectedFolder] = useState('');
  const [tags, setTags] = useState('');
  const [loading, setLoading] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      const stored = await loadSession();
      if (cancelled) return;

      if (!stored) {
        setStatus('signed-out');
        return;
      }

      try {
        const user = await fetchCurrentUser(stored.token);
        if (cancelled) return;
        const refreshed = { ...stored, user };
        await saveSession(refreshed);
        setSession(refreshed);
        setStatus('signed-in');
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          await signOut();
          setStatus('signed-out');
          return;
        }
        // API unreachable: keep the stored session so the popup still works offline.
        setSession(stored);
        setStatus('signed-in');
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs[0];
        if (!tab) return;
        const nextUrl = tab.url || '';
        setTabInfo({
          id: tab.id,
          title: tab.title || 'Untitled Web Page',
          url: nextUrl,
          favIconUrl: tab.favIconUrl,
        });
        setUrlInput(nextUrl);
        setSavedResource(null);

        if (tab.id !== undefined && /^https?:\/\//i.test(nextUrl)) {
          try {
            chrome.tabs.sendMessage(tab.id, { action: 'GET_DOM_METADATA' }, (response) => {
              if (chrome.runtime?.lastError) return;
              const hints = pickPageMetadata(response);
              if (hints) setPageHints(hints);
            });
          } catch {
            // Content script unavailable on this page; the API scraper handles it.
          }
        }
      });
    } else {
      // Browser fallback for local preview testing.
      const fallbackUrl = 'https://example.dev/article/building-better-apis';
      setTabInfo({
        title: 'Building Better APIs — Practical REST Design',
        url: fallbackUrl,
      });
      setUrlInput(fallbackUrl);
    }
  }, []);

  const loadFolders = async (token: string) => {
    setFoldersLoading(true);
    setFoldersError(null);
    try {
      const list = await fetchFolders(token);
      setFolders(list);
      setSelectedFolder((current) =>
        list.some((folder) => folder.id === current) ? current : list[0]?.id || '',
      );
    } catch (error) {
      setFolders([]);
      setSelectedFolder('');
      setFoldersError(error instanceof Error ? error.message : 'Could not load folders.');
    } finally {
      setFoldersLoading(false);
    }
  };

  useEffect(() => {
    if (!session) {
      setFolders([]);
      setSelectedFolder('');
      setFoldersError(null);
      return;
    }

    void loadFolders(session.token);
  }, [session]);

  const handleUnauthorized = async () => {
    await signOut();
    setSession(null);
    setStatus('signed-out');
  };

  const clearPreviewState = () => {
    setTabPreview('');
    setPreview(null);
    setPreviewError(null);
    setImageFailed(false);
    setSavedResource(null);
    setArchiveError(null);
  };

  const handleUrlChange = (value: string) => {
    setUrlInput(value);
    setCustomKind('');
    setCustomTitle('');
    clearPreviewState();
  };

  const useCurrentTab = () => {
    setUrlInput(tabInfo.url);
    setCustomKind('');
    setCustomTitle('');
    clearPreviewState();
  };

  useEffect(() => {
    if (!session || !urlInput.trim()) {
      setPreview(null);
      setPreviewLoading(false);
      setPreviewError(null);
      return;
    }
    if (!isValidHttpUrl(urlInput)) {
      setPreview(null);
      setPreviewLoading(false);
      setPreviewError(null);
      return;
    }

    let cancelled = false;
    const normalized = normalizeUrlInput(urlInput);
    const activeTabUrl = sameUrl(normalized, tabInfo.url) ? tabInfo.url : '';
    const hints = activeTabUrl ? pageHints : undefined;
    setPreview(null);

    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const metadata = await previewResource(session.token, normalized, hints);
        if (!cancelled) {
          setPreview(metadata);
          setImageFailed(false);
        }
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          await handleUnauthorized();
          return;
        }
        setPreview(null);
        setPreviewError(
          error instanceof Error ? error.message : 'Could not fetch metadata for this link.',
        );
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 480);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, urlInput, pageHints, tabInfo.url]);

  const handleLogin = async (identifier: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const nextSession = await signIn(identifier, password);
      setSession(nextSession);
      setStatus('signed-in');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Sign-in failed. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const capture = async () => {
    if (tabInfo.id === undefined) return;
    setCapturing(true);
    setArchiveError(null);
    try {
      setTabPreview(await captureTabPreview(tabInfo.id, tabInfo.url));
    } catch {
      setArchiveError('Could not capture the visible tab. Reopen the popup or save the link without a screenshot.');
    } finally {
      setCapturing(false);
    }
  };

  const handleSignOut = async () => {
    setTabPreview('');
    await signOut();
    setSession(null);
    setAuthError(null);
    setStatus('signed-out');
  };

  const handleArchive = async () => {
    if (!session) return;
    const normalized = normalizeUrlInput(urlInput);

    if (!isValidHttpUrl(normalized)) {
      setArchiveError('Paste a valid http(s) link to archive it.');
      return;
    }

    setLoading(true);
    setArchiveError(null);

    try {
      const activeTabUrl = sameUrl(normalized, tabInfo.url) ? tabInfo.url : '';
      const saved = await saveResource(session.token, {
        kind: customKind || undefined,
        title: customTitle.trim() || undefined,
        url: normalized,
        ...(tabPreview && normalized === tabInfo.url ? { tabPreview } : {}),
        folderId: selectedFolder || undefined,
        tags: tags
          .split(',')
          .map((tag) => tag.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 6),
        ...(activeTabUrl && pageHints ? { pageMetadata: pageHints } : {}),
      });
      setSavedResource(saved);
      // Only signal a change. Each workspace fetches its own authenticated data.
      void notifyWorkspaces().catch(() => {});
      setPreview((current) => ({
        url: saved.url || normalized,
        title: saved.title || current?.title || normalized,
        description: saved.description ?? current?.description ?? '',
        resourceType: saved.resourceType || current?.resourceType || 'ARTICLE',
        kind: (saved.resourceType || current?.resourceType || 'ARTICLE').toLowerCase(),
        thumbnailUrl: saved.thumbnailUrl ?? current?.thumbnailUrl ?? null,
        faviconUrl: saved.faviconUrl ?? current?.faviconUrl ?? null,
        siteName: saved.siteName ?? current?.siteName ?? null,
        author: saved.author ?? current?.author ?? null,
        durationMinutes: saved.durationMinutes ?? current?.durationMinutes ?? null,
        readingMinutes: saved.readingMinutes ?? current?.readingMinutes ?? 5,
        source: current?.source ?? 'save',
      }));
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        await handleUnauthorized();
        return;
      }
      setArchiveError(error instanceof Error ? error.message : 'Could not archive this link.');
    } finally {
      setLoading(false);
    }
  };

  if (status === 'loading') {
    return (
      <div className="flex min-h-[320px] w-[360px] items-center justify-center bg-brand-ink-900 text-brand-ink-300">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-berry-600 text-white shadow-lg shadow-brand-berry-600/30">
            <Bookmark className="h-6 w-6" />
          </div>
          <span className="flex items-center gap-2 text-[11px]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking your session…
          </span>
        </div>
      </div>
    );
  }

  if (status === 'signed-out' || !session) {
    return (
      <LoginView
        workspaceUrl={WORKSPACE_URL}
        busy={authBusy}
        error={authError}
        onSubmit={(identifier, password) => void handleLogin(identifier, password)}
      />
    );
  }

  const PreviewIcon = kindIcon(customKind || preview?.kind || preview?.resourceType);
  const activeTabSelected = Boolean(tabInfo.url && sameUrl(urlInput, tabInfo.url));
  const artwork = tabPreview || (!imageFailed ? preview?.thumbnailUrl : null);
  const metadataTitle =
    customTitle.trim() || preview?.title ||
    (previewLoading
      ? 'Fetching link metadata…'
      : activeTabSelected && tabInfo.title
        ? tabInfo.title
        : 'Paste any link to preview its metadata');
  const duration =
    preview?.durationMinutes && preview.durationMinutes > 0
      ? durationLabel(preview.durationMinutes, preview.kind)
      : null;

  return (
    <div className="flex max-h-[600px] w-[360px] flex-col space-y-3.5 overflow-y-auto bg-brand-ink-900 p-5 text-brand-ink-50">
      {/* Extension Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <div className="rounded-lg border border-brand-berry-500/30 bg-brand-berry-600/30 p-1.5 text-brand-coral-400">
            <Bookmark className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-white">ARCIVO</h1>
            <p className="max-w-[190px] truncate text-[10px] text-brand-ink-300">{session.user.email ?? '@' + session.user.username}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <span className="rounded-full border border-brand-sage-400/25 bg-brand-sage-400/10 px-2 py-0.5 font-mono text-[10px] text-brand-sage-300">
            Synced
          </span>
          <button
            onClick={() => void handleSignOut()}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-full p-1.5 text-brand-ink-300 transition-colors hover:bg-white/10 hover:text-brand-ink-50">
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Account row */}
      <div className="flex items-center gap-2">
        {session.user.avatarUrl ? (
          <img
            src={session.user.avatarUrl}
            alt={session.user.fullName}
            referrerPolicy="no-referrer"
            className="h-6 w-6 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-berry-600 text-[10px] font-semibold text-white">
            {initials(session.user.fullName)}
          </span>
        )}
        <span className="text-[11px] font-medium text-brand-ink-100">{session.user.fullName}</span>
      </div>

      {/* Link input */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="archive-link"
            className="flex items-center gap-1.5 text-[11px] font-medium text-brand-ink-200">
            <Link2 className="h-3.5 w-3.5 text-brand-coral-400" />
            Link to archive
          </label>
          {tabInfo.url && !activeTabSelected && isValidHttpUrl(tabInfo.url) && (
            <button
              type="button"
              onClick={useCurrentTab}
              className="text-[10px] font-semibold text-brand-coral-300 underline-offset-2 hover:underline">
              Use current tab
            </button>
          )}
        </div>
        <div className="relative">
          <Globe className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-ink-400" />
          <input
            id="archive-link"
            disabled={capturing || loading}
            type="text"
            value={urlInput}
            onChange={(event) => handleUrlChange(event.target.value)}
            placeholder="Paste any link — video, song, post, book…"
            className="w-full rounded-xl border border-brand-ink-400 bg-brand-ink-800 py-2 pl-8 pr-3 text-xs text-brand-ink-100 placeholder-brand-ink-300 focus:outline-none focus:ring-1 focus:ring-brand-coral-300"
          />
        </div>
        <p className="text-[10px] leading-relaxed text-brand-ink-400">
          Save Netflix titles, podcasts, courses, games and other web links.
        </p>
      </div>

      {tabInfo.id !== undefined && normalizeUrlInput(urlInput) === tabInfo.url && isValidHttpUrl(tabInfo.url) && !savedResource && (
        <button type="button" disabled={capturing || loading}
          onClick={() => tabPreview ? setTabPreview('') : void capture()}
          className="text-[11px] font-semibold text-brand-coral-300 hover:underline disabled:opacity-60">
          {capturing ? 'Capturing…' : tabPreview ? 'Remove screenshot' : 'Use visible tab screenshot as preview'}
        </button>
      )}
      {/* Metadata preview card */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-white/5">
        {artwork ? (
          <div className="relative h-32 w-full overflow-hidden bg-brand-ink-800">
            <img
              src={artwork}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-contain"
            />
            <span className="absolute left-2 top-2 rounded-md border border-white/20 bg-black/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white">
              {tabPreview ? 'Screenshot' : kindLabel(customKind || preview?.kind, preview?.resourceType)}
            </span>
          </div>
        ) : null}
        <div className="flex items-start gap-2.5 p-3">
          {!artwork ? (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-brand-berry-600 to-brand-coral-500 text-white">
              {previewLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PreviewIcon className="h-4 w-4" />
              )}
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-xs font-semibold leading-snug text-brand-ink-50">
              {metadataTitle}
            </p>
            {(preview?.siteName || preview?.author || previewLoading) && (
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-brand-ink-300">
                {previewLoading && (
                  <span className="flex items-center gap-1 text-brand-ink-300">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" /> Fetching metadata…
                  </span>
                )}
                {preview?.siteName && (
                  <span className="flex items-center gap-1">
                    {preview.faviconUrl && (
                      <img
                        src={preview.faviconUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(event) => {
                          event.currentTarget.style.display = 'none';
                        }}
                        className="h-3 w-3 rounded-sm"
                      />
                    )}
                    {preview.siteName}
                  </span>
                )}
                {preview?.author && <span className="truncate">· {preview.author}</span>}
              </div>
            )}
            {preview?.description && (
              <p className="mt-1.5 line-clamp-2 text-[10px] leading-relaxed text-brand-ink-300">
                {preview.description}
              </p>
            )}
            {preview && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border border-brand-sage-400/25 bg-brand-sage-400/10 px-1.5 py-0.5 text-[9px] font-medium text-brand-sage-300">
                  {kindLabel(customKind || preview.kind, preview.resourceType)}
                </span>
                {duration && (
                  <span className="rounded-full border border-brand-coral-400/25 bg-brand-coral-400/10 px-1.5 py-0.5 text-[9px] font-medium text-brand-coral-300">
                    {duration}
                  </span>
                )}
                {preview.source === 'page' && (
                  <span className="flex items-center gap-1 text-[9px] text-brand-ink-400">
                    <Sparkles className="h-2.5 w-2.5 text-brand-coral-400" /> Page metadata
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
        {preview?.duplicate && (
          <p className="px-3 py-2 text-xs text-brand-coral-300" role="status">Already archived in {preview.duplicate.folder} · {preview.duplicate.title}</p>
        )}
        {previewError && (
          <p className="border-t border-white/10 px-3 py-2 text-[10px] leading-relaxed text-brand-coral-300">
            {previewError}
          </p>
        )}
      </div>

      {!savedResource && <div className="grid grid-cols-2 gap-2 text-[11px] text-brand-ink-100">
        <label>Category
          <select aria-label="Category" value={customKind} disabled={loading}
            onChange={e => setCustomKind(e.target.value as Category | '')}
            className="mt-1 w-full rounded-lg bg-brand-ink-800 p-2">
            <option value="">Auto{preview ? ' · ' + kindLabel(preview.kind) : ''}</option>
            {Object.entries(categories).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label>Title (optional)
          <input value={customTitle} onChange={e => setCustomTitle(e.target.value)} maxLength={300}
            disabled={loading} placeholder="Use page title" className="mt-1 w-full rounded-lg bg-brand-ink-800 p-2"/>
        </label>
      </div>}

      {/* Destination Folder Selector */}
      <div className="space-y-1.5">
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-brand-ink-200">
          <Folder className="h-3.5 w-3.5 text-brand-coral-400" />
          Save to Folder
        </label>
        <select
          value={selectedFolder}
          onChange={(event) => setSelectedFolder(event.target.value)}
          disabled={foldersLoading || Boolean(foldersError) || folders.length === 0}
          className="w-full rounded-xl border border-white/10 bg-brand-ink-800 px-3 py-2 text-xs text-brand-ink-100 focus:outline-none focus:ring-1 focus:ring-brand-berry-500 disabled:cursor-not-allowed disabled:opacity-60">
          {foldersLoading && <option value="">Loading folders…</option>}
          {!foldersLoading && foldersError && <option value="">Folders unavailable</option>}
          {!foldersLoading && !foldersError && folders.length === 0 && <option value="">No folders yet</option>}
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>
              {folder.name}
            </option>
          ))}
        </select>
        {foldersError && (
          <div className="flex items-center justify-between gap-2 text-[10px] text-brand-coral-300" role="status">
            <span className="min-w-0 truncate">{foldersError}</span>
            <button
              type="button"
              onClick={() => session && void loadFolders(session.token)}
              disabled={foldersLoading}
              className="shrink-0 font-semibold underline underline-offset-2 hover:text-brand-coral-200 disabled:opacity-60">
              {foldersLoading ? 'Retrying…' : 'Retry'}
            </button>
          </div>
        )}
      </div>

      {/* Tags Input */}
      <div className="space-y-1.5">
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-brand-ink-200">
          <Tag className="h-3.5 w-3.5 text-brand-coral-400" />
          Tags (optional, comma separated)
        </label>
        <input
          type="text"
          value={tags}
          onChange={(event) => setTags(event.target.value)}
          placeholder="music, workout, inspiration"
          className="w-full rounded-xl border border-brand-ink-400 bg-white/5 px-3 py-2 text-xs text-brand-ink-100 placeholder-brand-ink-300 focus:outline-none focus:ring-1 focus:ring-brand-coral-300"
        />
      </div>

      {/* Save Action Button */}
      {archiveError && (
        <p className="rounded-lg border border-brand-berry-500/25 bg-brand-berry-500/10 px-2.5 py-1.5 text-[10px] leading-relaxed text-brand-coral-300">
          {archiveError}
        </p>
      )}
      {savedResource && (
        <div className="flex items-start gap-2 rounded-xl border border-brand-sage-400/25 bg-brand-sage-400/10 px-3 py-2 text-[10px] leading-relaxed text-brand-sage-200">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold text-white">Saved to Arcivo</p>
            <p className="truncate text-brand-sage-200/90">
              {savedResource.title} · metadata stored with your archive item
            </p>
          </div>
        </div>
      )}
      <button
        onClick={() => void handleArchive()}
        disabled={capturing || loading || Boolean(savedResource || preview?.duplicate)}
        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg transition-all ${
          savedResource
            ? 'bg-brand-sage-700 text-white'
            : 'bg-brand-berry-700 text-white shadow-brand-berry-600/30 enabled:hover:bg-brand-berry-800 disabled:bg-brand-ink-700 disabled:text-brand-ink-200'
        }`}>
        {savedResource ? (
          <>
            <Check className="h-4 w-4" /> Saved to Arcivo!
          </>
        ) : preview?.duplicate ? 'Already archived' : loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Fetching metadata & archiving…
          </>
        ) : (
          <>
            <Bookmark className="h-4 w-4" /> Archive This Link
          </>
        )}
      </button>

      <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[10px] text-brand-ink-400">
        <span>Link + preview + source details</span>
        <a
          href={WORKSPACE_URL}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 text-[11px] text-brand-ink-300 transition-colors hover:text-brand-coral-300">
          Open Workspace <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
