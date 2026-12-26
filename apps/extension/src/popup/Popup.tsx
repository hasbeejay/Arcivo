import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Layers,
  Library,
  Maximize2,
  RefreshCw,
  Settings,
  WifiOff,
} from 'lucide-react';
import {
  ApiError,
  fetchCollections,
  fetchCurrentUser,
  fetchFolders,
  fetchTags,
  signIn,
  signOut,
} from '../lib/api';
import {
  getActiveTabInfo,
  getTabContext,
  openExtensionWindow,
  openOptionsPage,
  sendToBackground,
  type ActiveTabInfo,
  type TabContext,
} from '../lib/browser';
import { EXTENSION_VERSION } from '../lib/config';
import {
  DEFAULT_SETTINGS,
  loadSession,
  loadSettings,
  saveSession,
} from '../lib/storage';
import type {
  ExtensionCollection,
  ExtensionFolder,
  ExtensionSettings,
  ExtensionTag,
  SavedResource,
  StoredSession,
} from '../lib/types';
import { ErrorBanner, Spinner, cx } from '../ui';
import { CollectionsTab } from './CollectionsTab';
import { LibraryTab } from './LibraryTab';
import { LoginView } from './LoginView';
import { SaveTab } from './SaveTab';

type Status = 'loading' | 'signed-out' | 'signed-in';
type TabKey = 'save' | 'library' | 'collections';

const TABS: Array<{ key: TabKey; label: string; icon: typeof Bookmark }> = [
  { key: 'save', label: 'Save', icon: Bookmark },
  { key: 'library', label: 'Library', icon: Library },
  { key: 'collections', label: 'Collections', icon: Layers },
];

function initialParams(): URLSearchParams {
  try {
    return new URLSearchParams(window.location.search);
  } catch {
    return new URLSearchParams();
  }
}

function initialTab(): TabKey {
  const value = initialParams().get('tab');
  return value === 'library' || value === 'collections' ? value : 'save';
}

export default function Popup() {
  const params = useMemo(initialParams, []);
  const fullMode = params.get('full') === '1';
  const initialQuery = params.get('q') ?? '';
  const initialUrl = params.get('url') ?? '';
  const initialResource = params.get('resource') ?? null;

  const [status, setStatus] = useState<Status>('loading');
  const [session, setSession] = useState<StoredSession | null>(null);
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);

  const [tabInfo, setTabInfo] = useState<ActiveTabInfo>({ title: '', url: '' });
  const [context, setContext] = useState<TabContext>({});

  const [folders, setFolders] = useState<ExtensionFolder[]>([]);
  const [tags, setTags] = useState<ExtensionTag[]>([]);
  const [collections, setCollections] = useState<ExtensionCollection[]>([]);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const [tab, setTab] = useState<TabKey>(initialTab);
  const [focusResourceId, setFocusResourceId] = useState<string | null>(initialResource);

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    document.body.classList.toggle('arcivo-full', fullMode);
    document.title = 'Arcivo';
  }, [fullMode]);

  const handleUnauthorized = useCallback(async () => {
    await signOut();
    setSession(null);
    setFolders([]);
    setTags([]);
    setCollections([]);
    setWorkspaceError(null);
    setAuthError('Your session expired. Sign in again to keep saving.');
    setStatus('signed-out');
  }, []);

  const loadWorkspace = useCallback(
    async (token: string, silent = false) => {
      if (!silent) setSyncing(true);
      setWorkspaceError(null);
      const [foldersResult, tagsResult, collectionsResult] = await Promise.allSettled([
        fetchFolders(token),
        fetchTags(token),
        fetchCollections(token),
      ]);

      const rejected = [foldersResult, tagsResult, collectionsResult].filter(
        (result): result is PromiseRejectedResult => result.status === 'rejected',
      );
      const unauthorized = rejected.find(
        (result) =>
          result.reason instanceof ApiError &&
          (result.reason.status === 401 || result.reason.status === 403),
      );
      if (unauthorized) {
        await handleUnauthorized();
        return;
      }

      if (foldersResult.status === 'fulfilled') setFolders(foldersResult.value);
      if (tagsResult.status === 'fulfilled') setTags(tagsResult.value);
      if (collectionsResult.status === 'fulfilled') setCollections(collectionsResult.value);

      if (rejected.length > 0) {
        const reason = rejected[0].reason;
        setWorkspaceError(
          reason instanceof Error ? reason.message : 'Could not sync some workspace data.',
        );
      }
      if (!silent) setSyncing(false);
    },
    [handleUnauthorized],
  );

  /* Initial boot: session, settings, active tab, context. */
  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      const [stored, loadedSettings, tab] = await Promise.all([
        loadSession(),
        loadSettings(),
        getActiveTabInfo(),
      ]);
      if (cancelled) return;
      setSettings(loadedSettings);
      setTabInfo(tab);
      const contextPromise: Promise<TabContext> =
        tab.id !== undefined ? getTabContext(tab.id) : Promise.resolve({});

      let validSession: StoredSession | null = stored;
      if (stored) {
        try {
          const user = await fetchCurrentUser(stored.token);
          const refreshed = { ...stored, user };
          await saveSession(refreshed);
          validSession = refreshed;
        } catch (error) {
          if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
            await signOut();
            validSession = null;
          }
          // Network/API errors keep the stored session for offline use.
        }
      }

      const loadedContext = await contextPromise;
      if (cancelled) return;
      setContext(loadedContext);

      if (!validSession) {
        setSession(null);
        setStatus('signed-out');
        return;
      }
      setSession(validSession);
      setStatus('signed-in');
      void loadWorkspace(validSession.token);
    };
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadWorkspace]);

  /* React to changes made from the options page or background. */
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      _areaName: string,
    ) => {
      if (changes['arcivo.settings']) {
        void loadSettings().then(setSettings);
      }
      if (changes['arcivo.session']) {
        if (!session) return;
        void loadSession().then((stored) => {
          if (!stored) {
            setSession(null);
            setFolders([]);
            setTags([]);
            setCollections([]);
            setWorkspaceError(null);
            setStatus('signed-out');
            return;
          }
          if (stored.token !== session.token) {
            setSession(stored);
            void loadWorkspace(stored.token);
          }
        });
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [session, loadWorkspace]);

  const reloadWorkspace = useCallback(async () => {
    if (!session) return;
    await loadWorkspace(session.token, true);
  }, [session, loadWorkspace]);

  const handleDataChanged = useCallback(async () => {
    void sendToBackground({ type: 'DATA_CHANGED' });
    await reloadWorkspace();
  }, [reloadWorkspace]);

  const handleLogin = async (identifier: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const next = await signIn(identifier, password);
      setSession(next);
      setStatus('signed-in');
      setTab(initialTab());
      void loadWorkspace(next.token);
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        setAuthError(
          'Cannot reach the Arcivo API. Check that the server is running — or change the API URL in Settings.',
        );
      } else {
        setAuthError(error instanceof Error ? error.message : 'Sign-in failed. Please try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaved = useCallback(
    async (resource: SavedResource, queued: boolean, _collectionIds: string[]) => {
      if (queued) {
        void sendToBackground({ type: 'PENDING_QUEUE_CHANGED' });
        return;
      }
      void sendToBackground({ type: 'DATA_CHANGED' });
      await reloadWorkspace();
    },
    [reloadWorkspace],
  );

  const handleFolderCreated = useCallback((folder: ExtensionFolder) => {
    setFolders((current) =>
      current.some((entry) => entry.id === folder.id) ? current : [...current, folder],
    );
    void sendToBackground({ type: 'DATA_CHANGED' });
  }, []);

  const openLibrary = useCallback((resourceId?: string) => {
    setFocusResourceId(resourceId ?? null);
    setTab('library');
  }, []);

  const openCollections = useCallback(() => {
    setTab('collections');
  }, []);

  /* ---------------------------------------------------------------------- */
  /* Loading & signed-out states                                             */
  /* ---------------------------------------------------------------------- */

  if (status === 'loading') {
    return (
      <div
        className={cx(
          'flex w-full flex-col items-center justify-center gap-3 bg-brand-ink-950 text-brand-ink-300',
          fullMode ? 'h-screen' : 'h-[600px] w-[400px]',
        )}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-berry-600 to-brand-coral-500 text-white shadow-lg shadow-brand-berry-950/50">
          <Bookmark className="h-6 w-6" aria-hidden="true" />
        </div>
        <span className="flex items-center gap-2 text-[11px]">
          <Spinner className="h-3.5 w-3.5" /> Checking your session…
        </span>
      </div>
    );
  }

  if (status === 'signed-out' || !session) {
    return (
      <div
        className={cx(
          'flex w-full flex-col items-center bg-brand-ink-950 text-brand-ink-50',
          fullMode ? 'min-h-screen py-10' : 'min-h-[520px] w-[400px] justify-center py-4',
        )}
      >
        <div className="w-full max-w-sm">
          <LoginView
            workspaceUrl={settings.workspaceUrl}
            busy={authBusy}
            error={authError}
            onSubmit={(identifier, password) => void handleLogin(identifier, password)}
          />
          <div className="mt-1 flex items-center justify-center gap-2 px-5 text-[10px] text-brand-ink-400">
            <button
              type="button"
              onClick={openOptionsPage}
              className="inline-flex items-center gap-1 font-medium text-brand-ink-300 transition-colors hover:text-brand-coral-300"
            >
              <Settings className="h-3 w-3" aria-hidden="true" /> Connection settings
            </button>
            <span>·</span>
            <span>{settings.apiBase.replace(/^https?:\/\//, '')}</span>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Signed-in shell                                                         */
  /* ---------------------------------------------------------------------- */

  return (
    <div
      className={cx(
        'flex w-full flex-col overflow-hidden bg-brand-ink-950 text-brand-ink-50',
        fullMode ? 'h-screen' : 'h-[600px] w-[400px]',
      )}
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-brand-ink-900/60 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-berry-600 to-brand-coral-500 text-white shadow-md shadow-brand-berry-950/50">
            <Bookmark className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] font-extrabold leading-none tracking-tight text-white">
              ARCIVO
              <span className="rounded border border-white/10 bg-white/[0.04] px-1 py-0.5 text-[7.5px] font-semibold tracking-wide text-brand-ink-300">
                v{EXTENSION_VERSION}
              </span>
            </p>
            <p className="mt-1 max-w-[160px] truncate text-[9.5px] text-brand-ink-400">
              {session.user.email ?? `@${session.user.username ?? 'account'}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <span
            title={workspaceError ?? 'Connected to Arcivo'}
            className={cx(
              'mr-1 inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold',
              workspaceError
                ? 'border-brand-coral-400/30 bg-brand-coral-400/10 text-brand-coral-200'
                : 'border-brand-sage-400/25 bg-brand-sage-400/10 text-brand-sage-200',
            )}
          >
            {syncing ? (
              <>
                <Spinner className="h-2.5 w-2.5" /> Syncing
              </>
            ) : workspaceError ? (
              <>
                <WifiOff className="h-2.5 w-2.5" aria-hidden="true" /> Offline
              </>
            ) : (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-brand-sage-400" /> Synced
              </>
            )}
          </span>
          <button
            type="button"
            title="Refresh workspace data"
            aria-label="Refresh workspace data"
            disabled={syncing}
            onClick={() => void reloadWorkspace()}
            className="arcivo-icon-btn"
          >
            <RefreshCw className={cx('h-3.5 w-3.5', syncing && 'animate-spin')} aria-hidden="true" />
          </button>
          {!fullMode && (
            <button
              type="button"
              title="Open full library window"
              aria-label="Open full library window"
              onClick={() => openExtensionWindow(tab === 'save' ? { tab: 'library' } : { tab })}
              className="arcivo-icon-btn"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            title="Settings & account"
            aria-label="Settings & account"
            onClick={openOptionsPage}
            className="arcivo-icon-btn"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Tabs */}
      <nav
        role="tablist"
        aria-label="Arcivo extension sections"
        className="grid grid-cols-3 gap-1 border-b border-white/[0.06] bg-brand-ink-900/40 px-3 py-2"
      >
        {TABS.map(({ key, label, icon: Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(key)}
              className={cx(
                'flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-colors',
                active
                  ? 'bg-white/[0.08] text-white shadow-sm shadow-black/20'
                  : 'text-brand-ink-300 hover:bg-white/[0.04] hover:text-brand-ink-100',
              )}
            >
              <Icon
                className={cx('h-3.5 w-3.5', active ? 'text-brand-coral-300' : 'text-brand-ink-400')}
                aria-hidden="true"
              />
              {label}
              {key === 'collections' && collections.length > 0 && (
                <span
                  className={cx(
                    'rounded-full px-1 text-[8.5px] font-bold tabular-nums',
                    active
                      ? 'bg-brand-berry-600 text-white'
                      : 'bg-white/[0.06] text-brand-ink-300',
                  )}
                >
                  {collections.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {workspaceError && (
        <div className="px-4 pt-2.5">
          <ErrorBanner
            action={
              <button
                type="button"
                onClick={() => void reloadWorkspace()}
                className="font-semibold underline underline-offset-2 hover:text-white"
              >
                Retry
              </button>
            }
          >
            {workspaceError}
          </ErrorBanner>
        </div>
      )}

      {/* Active tab */}
      <main className="flex min-h-0 flex-1 flex-col">
        {tab === 'save' && (
          <SaveTab
            session={session}
            settings={settings}
            folders={folders}
            tags={tags}
            collections={collections}
            tabInfo={tabInfo}
            context={context}
            workspaceUrl={settings.workspaceUrl}
            initialUrl={initialUrl}
            onUnauthorized={() => void handleUnauthorized()}
            onSaved={(resource, queued, collectionIds) =>
              void handleSaved(resource, queued, collectionIds)
            }
            onOpenLibrary={openLibrary}
            onOpenCollections={openCollections}
            onFolderCreated={handleFolderCreated}
          />
        )}
        {tab === 'library' && (
          <LibraryTab
            session={session}
            folders={folders}
            tags={tags}
            collections={collections}
            focusResourceId={focusResourceId}
            initialQuery={initialQuery}
            onFocusConsumed={() => setFocusResourceId(null)}
            onGoSave={() => setTab('save')}
            onUnauthorized={() => void handleUnauthorized()}
            onDataChanged={handleDataChanged}
            onCollectionsChanged={handleDataChanged}
          />
        )}
        {tab === 'collections' && (
          <CollectionsTab
            session={session}
            collections={collections}
            onUnauthorized={() => void handleUnauthorized()}
            onCollectionsChanged={handleDataChanged}
            onOpenResource={(resourceId) => openLibrary(resourceId)}
            onGoLibrary={() => openLibrary()}
          />
        )}
      </main>
    </div>
  );
}
