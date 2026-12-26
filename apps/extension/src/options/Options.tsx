import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ExternalLink,
  Folder,
  Info,
  Keyboard,
  Layers,
  LogOut,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  UserRound,
  WifiOff,
} from 'lucide-react';
import {
  ApiError,
  fetchCurrentUser,
  fetchFolders,
  probeApi,
  signIn,
  signOut,
} from '../lib/api';
import {
  openExternalUrl,
  openExtensionWindow,
  openShortcutSettings,
  sendToBackground,
} from '../lib/browser';
import {
  DEFAULT_API_BASE,
  DEFAULT_WORKSPACE_URL,
  EXTENSION_VERSION,
  normalizeApiBase,
  normalizeWorkspaceUrl,
  originPattern,
} from '../lib/config';
import {
  loadPendingSaves,
  loadSession,
  loadSettings,
  resetSettings,
  saveSession,
  saveSettings,
} from '../lib/storage';
import type {
  ExtensionFolder,
  ExtensionSettings,
  ExtensionTag,
  RetryPendingResult,
  SaveResultSummary,
  StoredSession,
} from '../lib/types';
import { Avatar, ErrorBanner, Label, Spinner, Toggle, cx } from '../ui';
import { TagEditor } from '../components/TagEditor';
import { LoginView } from '../popup/LoginView';

type Status = 'loading' | 'signed-out' | 'signed-in';

interface ProbeResult {
  ok: boolean;
  message: string;
}

function shortBase(base: string): string {
  return base.replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

/** Ask Chrome for access to a custom API origin. Must begin inside the click gesture. */
async function ensureApiPermission(apiBase: string): Promise<boolean> {
  let pattern: string | null = null;
  try {
    const parsed = new URL(normalizeApiBase(apiBase));
    const isBundledLocal =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      parsed.port === '4000';
    if (!isBundledLocal) pattern = originPattern(parsed.href);
  } catch {
    return false;
  }
  if (!pattern) return true;
  if (typeof chrome === 'undefined' || !chrome.permissions?.request) return true;
  try {
    return await chrome.permissions.request({ origins: [pattern] });
  } catch {
    return false;
  }
}

function CardHeader({
  icon: Icon,
  title,
  subtitle,
  action,
}: {
  icon: typeof Bookmark;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-coral-400/20 bg-brand-coral-400/10 text-brand-coral-300">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[13px] font-bold tracking-tight text-white">{title}</h2>
          {subtitle && (
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-brand-ink-400">{subtitle}</p>
          )}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

function ShortcutRow({ keys, children }: { keys: string[]; children: React.ReactNode }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <span className="min-w-0 text-[10.5px] leading-relaxed text-brand-ink-300">{children}</span>
      <span className="flex shrink-0 flex-wrap justify-end gap-1">
        {keys.map((key) => (
          <kbd
            key={key}
            className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-brand-ink-100 shadow-sm shadow-black/20"
          >
            {key}
          </kbd>
        ))}
      </span>
    </li>
  );
}

export default function Options() {
  const [status, setStatus] = useState<Status>('loading');
  const [session, setSession] = useState<StoredSession | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);

  const [settings, setSettings] = useState<ExtensionSettings>({
    apiBase: DEFAULT_API_BASE,
    workspaceUrl: DEFAULT_WORKSPACE_URL,
    defaultFolderId: null,
    defaultTags: [],
    showBadge: true,
    notifications: true,
    autoScreenshot: false,
  });
  const [folders, setFolders] = useState<ExtensionFolder[]>([]);
  const [tags, setTags] = useState<ExtensionTag[]>([]);
  const [foldersError, setFoldersError] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [apiBaseInput, setApiBaseInput] = useState(DEFAULT_API_BASE);
  const [workspaceUrlInput, setWorkspaceUrlInput] = useState(DEFAULT_WORKSPACE_URL);
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);

  const [pendingCount, setPendingCount] = useState(0);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [retryBusy, setRetryBusy] = useState(false);
  const [toolsMessage, setToolsMessage] = useState<string | null>(null);
  const [toolsError, setToolsError] = useState<string | null>(null);

  const [savedToast, setSavedToast] = useState<string | null>(null);
  const savedTimer = useRef<number | undefined>(undefined);

  const flashSaved = useCallback((message: string) => {
    setSavedToast(message);
    if (savedTimer.current) window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSavedToast(null), 2800);
  }, []);

  useEffect(
    () => () => {
      if (savedTimer.current) window.clearTimeout(savedTimer.current);
    },
    [],
  );

  const refreshPending = useCallback(async () => {
    const response = await sendToBackground<{ pending?: number }>({ type: 'GET_PENDING_COUNT' });
    if (response && typeof response.pending === 'number') {
      setPendingCount(response.pending);
      return;
    }
    setPendingCount((await loadPendingSaves()).length);
  }, []);

  const clearAccount = useCallback(async () => {
    await signOut();
    setSession(null);
    setFolders([]);
    setTags([]);
    setFoldersError(null);
    setStatus('signed-out');
    void sendToBackground({ type: 'SETTINGS_CHANGED' });
  }, []);

  const loadFolders = useCallback(
    async (token: string) => {
      try {
        setFolders(await fetchFolders(token));
        setFoldersError(null);
      } catch (error) {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          await clearAccount();
          setAuthError('Your session expired. Sign in again.');
          return;
        }
        setFoldersError(error instanceof Error ? error.message : 'Could not load folders.');
      }
    },
    [clearAccount],
  );

  /* Boot: load settings, session, folder list and pending queue. */
  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      const [stored, loaded] = await Promise.all([loadSession(), loadSettings()]);
      if (cancelled) return;
      setSettings(loaded);
      setApiBaseInput(loaded.apiBase);
      setWorkspaceUrlInput(loaded.workspaceUrl);
      void refreshPending();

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
        void loadFolders(refreshed.token);
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          await signOut();
          setSession(null);
          setStatus('signed-out');
          return;
        }
        // API offline: keep the stored account so settings remain editable.
        setSession(stored);
        setStatus('signed-in');
        setAccountNotice(
          'Could not verify your session right now — showing your saved account. Some workspace data may be unavailable.',
        );
        void loadFolders(stored.token);
      }
    };
    void boot();
    return () => {
      cancelled = true;
    };
  }, [loadFolders, refreshPending]);

  /* Keep pending queue count fresh when retries complete in the background. */
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes['arcivo.pending-saves']) void refreshPending();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [refreshPending]);

  const handleLogin = async (identifier: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const next = await signIn(identifier, password);
      setSession(next);
      setStatus('signed-in');
      setAccountNotice(null);
      void refreshPending();
      void sendToBackground({ type: 'SETTINGS_CHANGED' });
      void loadFolders(next.token);
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        setAuthError(
          'Cannot reach the Arcivo API. Check that the server is running, or update the API URL below.',
        );
      } else {
        setAuthError(error instanceof Error ? error.message : 'Sign-in failed. Please try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await clearAccount();
    setAuthError(null);
    setAccountNotice(null);
  };

  const updateSettings = async (patch: Partial<ExtensionSettings>, message = 'Settings saved.') => {
    setSavingSettings(true);
    setSettingsError(null);
    try {
      const next = await saveSettings(patch);
      setSettings(next);
      void sendToBackground({ type: 'SETTINGS_CHANGED' });
      flashSaved(message);
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveConnection = async () => {
    setProbeResult(null);
    setSettingsError(null);

    const nextApi = normalizeApiBase(apiBaseInput);
    const nextWorkspace = normalizeWorkspaceUrl(workspaceUrlInput);
    if (!/^https?:\/\//i.test(nextApi)) {
      setProbeResult({ ok: false, message: 'Enter a valid http(s) API URL, e.g. http://localhost:4000/api/v1.' });
      return;
    }
    if (!/^https?:\/\//i.test(nextWorkspace)) {
      setProbeResult({ ok: false, message: 'Enter a valid http(s) workspace URL.' });
      return;
    }

    setProbing(true);
    // Must run first so Chrome still treats this as a user gesture.
    const granted = await ensureApiPermission(nextApi);
    if (!granted) {
      setProbeResult({
        ok: false,
        message: `Chrome blocked access to ${nextApi}. Allow the host permission when prompted to use this API.`,
      });
      setProbing(false);
      return;
    }

    try {
      const next = await saveSettings({ apiBase: nextApi, workspaceUrl: nextWorkspace });
      setSettings(next);
      setApiBaseInput(next.apiBase);
      setWorkspaceUrlInput(next.workspaceUrl);
      void sendToBackground({ type: 'SETTINGS_CHANGED' });
      flashSaved('Connection settings saved.');
      const probe = await probeApi(next.apiBase, session?.token);
      setProbeResult({ ok: probe.ok, message: probe.message });
    } catch (error) {
      setProbeResult({
        ok: false,
        message: error instanceof Error ? error.message : 'Could not save connection settings.',
      });
    } finally {
      setProbing(false);
    }
  };

  const handleResetAll = async () => {
    setSavingSettings(true);
    setSettingsError(null);
    try {
      await resetSettings();
      const defaults = await loadSettings();
      setSettings(defaults);
      setApiBaseInput(defaults.apiBase);
      setWorkspaceUrlInput(defaults.workspaceUrl);
      setProbeResult(null);
      void sendToBackground({ type: 'SETTINGS_CHANGED' });
      flashSaved('All settings reset to defaults.');
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : 'Could not reset settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveAllTabs = async () => {
    if (bulkBusy) return;
    setBulkBusy(true);
    setToolsMessage(null);
    setToolsError(null);
    try {
      const result = await sendToBackground<SaveResultSummary>({ type: 'SAVE_ALL_TABS' });
      if (!result) {
        setToolsError('Could not reach the extension background worker. Reload the extension and try again.');
        return;
      }
      if (result.error && result.total === 0) {
        setToolsError(result.error);
        return;
      }
      const parts = [`${result.saved} saved`];
      if (result.duplicates) parts.push(`${result.duplicates} already saved`);
      if (result.queued) parts.push(`${result.queued} queued offline`);
      if (result.failed) parts.push(`${result.failed} failed`);
      setToolsMessage(
        `Scanned ${result.total} tab${result.total === 1 ? '' : 's'} · ${parts.join(' · ')}${
          result.error ? ` · ${result.error}` : ''
        }`,
      );
      await refreshPending();
    } catch (error) {
      setToolsError(error instanceof Error ? error.message : 'Could not save open tabs.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRetryPending = async () => {
    if (retryBusy) return;
    setRetryBusy(true);
    setToolsMessage(null);
    setToolsError(null);
    try {
      const result = await sendToBackground<RetryPendingResult>({ type: 'RETRY_PENDING' });
      if (!result) {
        setToolsError('Could not reach the extension background worker.');
        return;
      }
      if (result.error && result.attempted === 0) {
        setToolsError(result.error);
      }
      if (result.attempted > 0) {
        const parts = [`${result.saved} synced`];
        if (result.duplicates) parts.push(`${result.duplicates} already saved`);
        if (result.dropped) parts.push(`${result.dropped} dropped`);
        parts.push(`${result.remaining} remaining`);
        setToolsMessage(`Queued links retried · ${parts.join(' · ')}${result.error ? ` · ${result.error}` : ''}`);
      }
      await refreshPending();
    } catch (error) {
      setToolsError(error instanceof Error ? error.message : 'Could not retry queued links.');
    } finally {
      setRetryBusy(false);
    }
  };

  const defaultFolderValid =
    settings.defaultFolderId && folders.some((folder) => folder.id === settings.defaultFolderId);

  return (
    <div className="min-h-screen bg-brand-ink-950 text-brand-ink-50">
      {/* Ambient background accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72 opacity-60"
        style={{
          background:
            'radial-gradient(600px 220px at 15% 0%, rgba(232,74,95,0.16), transparent 70%), radial-gradient(520px 200px at 85% 0%, rgba(150,180,158,0.12), transparent 70%)',
        }}
      />

      <div className="relative mx-auto max-w-5xl px-5 py-8 sm:px-8">
        {/* Page header */}
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-berry-600 to-brand-coral-500 text-white shadow-lg shadow-brand-berry-950/50">
              <Bookmark className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                Arcivo <span className="text-brand-coral-300">Companion</span>
              </h1>
              <p className="text-[11px] text-brand-ink-400">
                Extension settings · v{EXTENSION_VERSION}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openExtensionWindow({ tab: 'library' })}
              className="arcivo-btn-secondary"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" /> Open library window
            </button>
            <button
              type="button"
              onClick={() => openExternalUrl(settings.workspaceUrl)}
              className="arcivo-btn-primary px-3.5 py-2 text-[11px]"
            >
              Open workspace <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          {/* Left column */}
          <div className="space-y-5">
            {/* Account */}
            {status === 'loading' ? (
              <section className="arcivo-card flex items-center justify-center gap-2 p-8 text-[11px] text-brand-ink-300">
                <Spinner className="h-4 w-4" /> Checking your account…
              </section>
            ) : status === 'signed-out' || !session ? (
              <section className="arcivo-card overflow-hidden">
                <LoginView
                  workspaceUrl={settings.workspaceUrl}
                  busy={authBusy}
                  error={authError}
                  onSubmit={(identifier, password) => void handleLogin(identifier, password)}
                />
              </section>
            ) : (
              <section className="arcivo-card p-5">
                <CardHeader
                  icon={UserRound}
                  title="Account"
                  subtitle="Your extension is linked to this Arcivo workspace account."
                />
                {accountNotice && (
                  <div className="mb-3">
                    <ErrorBanner>{accountNotice}</ErrorBanner>
                  </div>
                )}
                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                  <Avatar user={session.user} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-white">
                      {session.user.fullName}
                    </p>
                    <p className="truncate text-[11px] text-brand-ink-300">
                      {session.user.email ?? (session.user.username ? `@${session.user.username}` : 'Arcivo account')}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-[9.5px] text-brand-ink-400">
                      <ShieldCheck className="h-3 w-3 text-brand-sage-400" aria-hidden="true" />
                      Extension token valid until{' '}
                      {new Date(session.expiresAt).toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="arcivo-btn-secondary hover:border-brand-berry-500/40 hover:text-brand-coral-200"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign out
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshPending()}
                    className="arcivo-btn-ghost"
                    title="Refresh queued save count"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" /> Refresh queue
                  </button>
                </div>
              </section>
            )}

            {/* Saving defaults */}
            <section className="arcivo-card p-5">
              <CardHeader
                icon={SlidersHorizontal}
                title="Saving defaults"
                subtitle="Applied to quick saves, the context menu and bulk tab saves."
                action={
                  savingSettings ? (
                    <span className="flex items-center gap-1 text-[9.5px] text-brand-ink-400">
                      <Spinner className="h-3 w-3" /> Saving
                    </span>
                  ) : undefined
                }
              />
              {settingsError && (
                <div className="mb-3">
                  <ErrorBanner>{settingsError}</ErrorBanner>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <Label htmlFor="options-default-folder" icon={Folder}>
                    Default folder
                  </Label>
                  <select
                    id="options-default-folder"
                    value={defaultFolderValid ? settings.defaultFolderId ?? '' : ''}
                    disabled={!session || savingSettings}
                    onChange={(event) =>
                      void updateSettings(
                        { defaultFolderId: event.target.value || null },
                        'Default folder saved.',
                      )
                    }
                    className="arcivo-select"
                  >
                    <option value="">No default folder</option>
                    {folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name}
                      </option>
                    ))}
                    {settings.defaultFolderId && !defaultFolderValid && (
                      <option value="">Previous folder (no longer available)</option>
                    )}
                  </select>
                  {!session && (
                    <p className="mt-1.5 text-[10px] text-brand-ink-400">
                      Sign in above to choose a folder or default tags.
                    </p>
                  )}
                  {foldersError && session && (
                    <p className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-brand-coral-300">
                      <span className="min-w-0 truncate">{foldersError}</span>
                      <button
                        type="button"
                        onClick={() => void loadFolders(session.token)}
                        className="shrink-0 font-semibold underline underline-offset-2 hover:text-white"
                      >
                        Retry
                      </button>
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="arcivo-label">
                      <Tag className="h-3.5 w-3.5 text-brand-coral-400" aria-hidden="true" /> Default
                      tags
                    </span>
                    <span className="text-[9.5px] text-brand-ink-400">
                      {settings.defaultTags.length}/10
                    </span>
                  </div>
                  <TagEditor
                    value={settings.defaultTags}
                    onChange={(next) => void updateSettings({ defaultTags: next }, 'Default tags saved.')}
                    suggestions={tags.map((tag) => tag.name)}
                    placeholder="Add tags applied to every quick save"
                    disabled={!session || savingSettings}
                  />
                </div>

                <div className="space-y-2">
                  <Toggle
                    checked={settings.autoScreenshot}
                    onChange={(next) =>
                      void updateSettings({ autoScreenshot: next }, 'Screenshot preference saved.')
                    }
                    label="Auto-capture screenshot"
                    description="When the popup opens on an http(s) tab, attach a screenshot of the visible page automatically. The screenshot is only uploaded when you save."
                  />
                  <Toggle
                    checked={settings.showBadge}
                    onChange={(next) =>
                      void updateSettings({ showBadge: next }, 'Badge preference saved.')
                    }
                    label="Toolbar badge count"
                    description="Show the number of saves in your library on the Arcivo toolbar icon."
                  />
                  <Toggle
                    checked={settings.notifications}
                    onChange={(next) =>
                      void updateSettings({ notifications: next }, 'Notification preference saved.')
                    }
                    label="Desktop notifications"
                    description="Confirm quick saves, queued offline links and session expiry with a notification."
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right column */}
          <div className="space-y-5">
            {/* Connection */}
            <section className="arcivo-card p-5">
              <CardHeader
                icon={Server}
                title="Connection"
                subtitle="Point the extension at your Arcivo API and workspace. Defaults work with the local dev stack."
              />
              <div className="space-y-3.5">
                <div>
                  <Label htmlFor="options-api-base">API URL</Label>
                  <input
                    id="options-api-base"
                    type="url"
                    spellCheck={false}
                    autoCapitalize="none"
                    value={apiBaseInput}
                    disabled={probing}
                    onChange={(event) => setApiBaseInput(event.target.value)}
                    placeholder={DEFAULT_API_BASE}
                    className="arcivo-input font-mono text-[11px]"
                  />
                  <p className="mt-1 text-[9.5px] leading-relaxed text-brand-ink-400">
                    A bare origin like <span className="font-mono">http://localhost:4000</span>{' '}
                    automatically becomes <span className="font-mono">/api/v1</span>. Custom hosts
                    ask Chrome for permission once.
                  </p>
                </div>
                <div>
                  <Label htmlFor="options-workspace-url">Workspace URL</Label>
                  <input
                    id="options-workspace-url"
                    type="url"
                    spellCheck={false}
                    autoCapitalize="none"
                    value={workspaceUrlInput}
                    disabled={probing}
                    onChange={(event) => setWorkspaceUrlInput(event.target.value)}
                    placeholder={DEFAULT_WORKSPACE_URL}
                    className="arcivo-input font-mono text-[11px]"
                  />
                  <p className="mt-1 text-[9.5px] leading-relaxed text-brand-ink-400">
                    Used for “Open workspace” links and live sync with open Arcivo tabs.
                  </p>
                </div>

                {probeResult && (
                  <div
                    role="status"
                    className={cx(
                      'flex items-start gap-2 rounded-xl border px-3 py-2 text-[10.5px] leading-relaxed',
                      probeResult.ok
                        ? 'border-brand-sage-400/30 bg-brand-sage-400/10 text-brand-sage-100'
                        : 'border-brand-berry-500/30 bg-brand-berry-500/10 text-brand-coral-200',
                    )}
                  >
                    {probeResult.ok ? (
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-sage-300"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertCircle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-coral-300"
                        aria-hidden="true"
                      />
                    )}
                    <span className="min-w-0 flex-1">{probeResult.message}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={probing}
                    onClick={() => void handleSaveConnection()}
                    className="arcivo-btn-primary px-4 py-2"
                  >
                    {probing ? (
                      <>
                        <Spinner className="h-3.5 w-3.5" /> Saving &amp; testing…
                      </>
                    ) : (
                      <>
                        Save &amp; test connection <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={probing}
                    onClick={() => {
                      setApiBaseInput(DEFAULT_API_BASE);
                      setWorkspaceUrlInput(DEFAULT_WORKSPACE_URL);
                      setProbeResult(null);
                    }}
                    className="arcivo-btn-ghost"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" /> Default URLs
                  </button>
                </div>

                <p className="border-t border-white/[0.06] pt-3 text-[9.5px] leading-relaxed text-brand-ink-400">
                  Active API:{' '}
                  <span className="font-mono text-brand-ink-300">{shortBase(settings.apiBase)}</span>
                  {' · '}Workspace:{' '}
                  <span className="font-mono text-brand-ink-300">
                    {shortBase(settings.workspaceUrl)}
                  </span>
                </p>
              </div>
            </section>

            {/* Tools & shortcuts */}
            <section className="arcivo-card p-5">
              <CardHeader
                icon={Keyboard}
                title="Tools & shortcuts"
                subtitle="Bulk capture, queued saves and everything you can trigger without opening the popup."
              />

              <div className="space-y-3">
                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold text-brand-ink-100">
                        Save all open tabs
                      </p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-brand-ink-400">
                        Archives up to 60 unique http(s) tabs in this window using your defaults.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={bulkBusy || !session}
                      onClick={() => void handleSaveAllTabs()}
                      className="arcivo-btn-secondary shrink-0"
                    >
                      {bulkBusy ? (
                        <>
                          <Spinner className="h-3.5 w-3.5" /> Archiving…
                        </>
                      ) : (
                        <>
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" /> Save all tabs
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-ink-100">
                        Offline queue
                        <span
                          className={cx(
                            'rounded-full px-1.5 py-0.5 text-[9px] font-bold tabular-nums',
                            pendingCount > 0
                              ? 'bg-brand-coral-400/15 text-brand-coral-200'
                              : 'bg-white/[0.06] text-brand-ink-300',
                          )}
                        >
                          {pendingCount} pending
                        </span>
                      </p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-brand-ink-400">
                        Links saved while the API was unreachable are retried automatically every few
                        minutes.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={retryBusy || pendingCount === 0 || !session}
                      onClick={() => void handleRetryPending()}
                      className="arcivo-btn-secondary shrink-0"
                    >
                      {retryBusy ? (
                        <>
                          <Spinner className="h-3.5 w-3.5" /> Syncing…
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry now
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {toolsMessage && (
                  <div className="flex items-start gap-2 rounded-xl border border-brand-sage-400/25 bg-brand-sage-400/10 px-3 py-2 text-[10.5px] leading-relaxed text-brand-sage-100">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-sage-300" aria-hidden="true" />
                    <span className="min-w-0 flex-1">{toolsMessage}</span>
                  </div>
                )}
                {toolsError && <ErrorBanner>{toolsError}</ErrorBanner>}
              </div>

              <ul className="mt-4 divide-y divide-white/[0.06] border-t border-white/[0.06]">
                <ShortcutRow keys={['Alt', 'Shift', 'A']}>
                  Open the Arcivo quick save popup
                </ShortcutRow>
                <ShortcutRow keys={['Alt', 'Shift', 'S']}>
                  Instantly archive the current page with your default folder, tags and note rules
                </ShortcutRow>
                <ShortcutRow keys={['arcivo', 'Space']}>
                  Search your archive in the address bar, or paste a URL to archive it
                </ShortcutRow>
                <ShortcutRow keys={['Right-click', 'page']}>
                  Archive page, link or image to Arcivo
                </ShortcutRow>
                <ShortcutRow keys={['Right-click', 'selection']}>
                  Save highlighted text as an Arcivo note (linked if the page is already saved)
                </ShortcutRow>
              </ul>
              <p className="mt-2 text-[9.5px] leading-relaxed text-brand-ink-400">
                Shortcuts can be changed at any time in Chrome&apos;s extension shortcut manager.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={openShortcutSettings} className="arcivo-btn-secondary">
                  <Keyboard className="h-3.5 w-3.5" aria-hidden="true" /> Change keyboard shortcuts
                </button>
                <button
                  type="button"
                  onClick={() => openExtensionWindow({ tab: 'library' })}
                  className="arcivo-btn-secondary"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" /> Open library
                </button>
              </div>
            </section>
          </div>
        </div>

        {/* About */}
        <section className="arcivo-card mt-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-sage-400/20 bg-brand-sage-400/10 text-brand-sage-300">
                <Info className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="max-w-2xl">
                <h2 className="text-[13px] font-bold tracking-tight text-white">
                  About Arcivo Companion v{EXTENSION_VERSION}
                </h2>
                <p className="mt-1 text-[10.5px] leading-relaxed text-brand-ink-300">
                  Arcivo turns scattered links into your personal internet archive. This companion
                  adds one-click saving with live metadata and screenshots, a searchable library,
                  favorites, folders, tags, notes, collections, smart notifications, context-menu
                  capture and an offline queue. Your session is stored locally in this browser; each
                  workspace tab fetches its own authenticated data when a save happens.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[9.5px] text-brand-ink-400">
                  <span className="arcivo-chip">
                    <WifiOff className="h-2.5 w-2.5" aria-hidden="true" /> Offline queue
                  </span>
                  <span className="arcivo-chip">Screenshot capture</span>
                  <span className="arcivo-chip">Collections &amp; notes</span>
                  <span className="arcivo-chip">Omnibox search</span>
                  <span className="arcivo-chip">Context menus</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => void handleResetAll()}
              className="arcivo-btn-secondary shrink-0 hover:border-brand-berry-500/40 hover:text-brand-coral-200"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset all settings
            </button>
          </div>
        </section>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-brand-ink-500">
          <span>Arcivo Companion Extension · Manifest V3 · Built for your personal web archive</span>
          <button
            type="button"
            onClick={() => openExternalUrl(settings.workspaceUrl)}
            className="inline-flex items-center gap-1 text-brand-ink-400 transition-colors hover:text-brand-coral-300"
          >
            {shortBase(settings.workspaceUrl)} <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
          </button>
        </footer>
      </div>

      {savedToast && (
        <div
          role="status"
          className="arcivo-animate-in fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-brand-sage-400/35 bg-brand-ink-900/95 px-3.5 py-2.5 text-[11px] font-semibold text-brand-sage-100 shadow-xl shadow-black/40 backdrop-blur"
        >
          <CheckCircle2 className="h-4 w-4 text-brand-sage-300" aria-hidden="true" />
          {savedToast}
        </div>
      )}
    </div>
  );
}
