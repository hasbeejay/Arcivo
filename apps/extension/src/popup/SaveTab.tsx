import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  Globe,
  Library,
  Link2,
  Loader2,
  Music2,
  PlayCircle,
  Plus,
  Quote,
  Sparkles,
  Tag,
  WifiOff,
  X,
} from 'lucide-react';
import { categories, isWatchable, type Category } from '../../../api/src/modules/scraper/catalog';
import {
  ApiError,
  addCollectionItem,
  createFolder,
  previewResource,
  saveResource,
} from '../lib/api';
import { sendToBackground, type ActiveTabInfo, type TabContext } from '../lib/browser';
import { captureTabPreview } from '../lib/capture';
import {
  durationLabel,
  hostLabel,
  isValidHttpUrl,
  kindLabel,
  normalizeUrlInput,
  sameUrl,
} from '../lib/metadata';
import {
  enqueuePendingSave,
  loadPendingSaves,
  removePendingSave,
} from '../lib/storage';
import { FOLDER_COLORS } from '../lib/theme';
import type {
  ExtensionCollection,
  ExtensionFolder,
  ExtensionSettings,
  ExtensionTag,
  ResourcePreview,
  SaveResourceInput,
  SavedResource,
  StoredSession,
} from '../lib/types';
import { ErrorBanner, Label, Spinner, cx } from '../ui';
import { TagEditor } from '../components/TagEditor';

interface SaveTabProps {
  session: StoredSession;
  settings: ExtensionSettings;
  folders: ExtensionFolder[];
  tags: ExtensionTag[];
  collections: ExtensionCollection[];
  tabInfo: ActiveTabInfo;
  context: TabContext;
  workspaceUrl: string;
  initialUrl?: string;
  onUnauthorized: () => void;
  onSaved: (resource: SavedResource, queued: boolean, collectionIds: string[]) => void;
  onOpenLibrary: (resourceId?: string) => void;
  onOpenCollections: () => void;
  onFolderCreated: (folder: ExtensionFolder) => void;
}

function kindIcon(kind?: string) {
  if (kind === 'music' || kind === 'podcast') return Music2;
  if (kind && isWatchable(kind)) return PlayCircle;
  return FileText;
}

function quoteSelection(selection: string): string {
  return selection
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n');
}

export function SaveTab({
  session,
  settings,
  folders,
  tags,
  collections,
  tabInfo,
  context,
  workspaceUrl,
  initialUrl,
  onUnauthorized,
  onSaved,
  onOpenLibrary,
  onOpenCollections,
  onFolderCreated,
}: SaveTabProps) {
  const [urlInput, setUrlInput] = useState(initialUrl || tabInfo.url || '');
  const [customKind, setCustomKind] = useState<Category | ''>('');
  const [customTitle, setCustomTitle] = useState('');
  const [selectedFolder, setSelectedFolder] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(() => [...settings.defaultTags]);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const [preview, setPreview] = useState<ResourcePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const [tabPreview, setTabPreview] = useState('');
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const autoCapturedRef = useRef('');

  const [loading, setLoading] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [savedResource, setSavedResource] = useState<SavedResource | null>(null);
  const [queuedTitle, setQueuedTitle] = useState<string | null>(null);
  const [collectionNotice, setCollectionNotice] = useState<string | null>(null);

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<string>(FOLDER_COLORS[0]);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);

  const activeTabSelected = Boolean(
    tabInfo.url && isValidHttpUrl(tabInfo.url) && sameUrl(urlInput, tabInfo.url),
  );
  const isSuccessView = Boolean(savedResource || queuedTitle);
  const activeHints = activeTabSelected ? context.metadata : undefined;
  const activeSelection = activeTabSelected ? context.selection : undefined;

  /* Keep a sensible default folder when folders load or change. */
  useEffect(() => {
    setSelectedFolder((current) => {
      if (current && folders.some((folder) => folder.id === current)) return current;
      const preferred =
        settings.defaultFolderId && folders.some((folder) => folder.id === settings.defaultFolderId)
          ? settings.defaultFolderId
          : '';
      if (preferred) return preferred;
      if (current === '') {
        // Preserve an explicit “No folder” choice unless folders just loaded for the first time.
        return folders[0]?.id ?? '';
      }
      return folders[0]?.id ?? '';
    });
  }, [folders, settings.defaultFolderId]);

  /* Live metadata preview for the URL in the input. */
  useEffect(() => {
    if (!urlInput.trim() || !isValidHttpUrl(urlInput)) {
      setPreview(null);
      setPreviewLoading(false);
      setPreviewError(null);
      return;
    }
    if (savedResource || queuedTitle) return;

    let cancelled = false;
    const normalized = normalizeUrlInput(urlInput);
    const hints = sameUrl(normalized, tabInfo.url) ? context.metadata : undefined;
    setPreviewLoading(true);
    setPreviewError(null);

    const timer = window.setTimeout(async () => {
      try {
        const result = await previewResource(session.token, normalized, hints);
        if (cancelled) return;
        setPreview(result);
        setImageFailed(false);
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          onUnauthorized();
          return;
        }
        setPreview(null);
        setPreviewError(
          error instanceof Error ? error.message : 'Could not fetch metadata for this link.',
        );
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.token, urlInput, context.metadata, tabInfo.url, savedResource, queuedTitle]);

  const capture = async (auto = false) => {
    if (tabInfo.id === undefined || !tabInfo.url) return;
    setCapturing(true);
    setCaptureError(null);
    try {
      const data = await captureTabPreview(tabInfo.id, tabInfo.url);
      setTabPreview(data);
    } catch (error) {
      if (!auto) {
        setCaptureError(
          error instanceof Error
            ? error.message
            : 'Could not capture the visible tab. Save the link without a screenshot.',
        );
      }
    } finally {
      setCapturing(false);
    }
  };

  /* Auto-screenshot setting: capture once per active tab URL. */
  useEffect(() => {
    if (!settings.autoScreenshot || isSuccessView) return;
    if (tabInfo.id === undefined || !isValidHttpUrl(tabInfo.url)) return;
    if (!activeTabSelected) return;
    if (autoCapturedRef.current === tabInfo.url) return;
    autoCapturedRef.current = tabInfo.url;
    if (!tabPreview) void capture(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.autoScreenshot, activeTabSelected, tabInfo.id, tabInfo.url, isSuccessView]);

  const clearSavedState = () => {
    setSavedResource(null);
    setQueuedTitle(null);
    setCollectionNotice(null);
    setArchiveError(null);
    setCaptureError(null);
  };

  const handleUrlChange = (value: string) => {
    setUrlInput(value);
    setCustomKind('');
    setCustomTitle('');
    setTabPreview('');
    setCaptureError(null);
    setImageFailed(false);
    setArchiveError(null);
  };

  const useCurrentTab = () => {
    handleUrlChange(tabInfo.url);
  };

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name) {
      setFolderError('Give your folder a name.');
      return;
    }
    setCreatingFolder(true);
    setFolderError(null);
    try {
      const folder = await createFolder(session.token, { name, color: newFolderColor });
      onFolderCreated(folder);
      setSelectedFolder(folder.id);
      setNewFolderOpen(false);
      setNewFolderName('');
      setNewFolderColor(FOLDER_COLORS[0]);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        onUnauthorized();
        return;
      }
      setFolderError(error instanceof Error ? error.message : 'Could not create folder.');
    } finally {
      setCreatingFolder(false);
    }
  };

  const insertSelection = () => {
    if (!activeSelection) return;
    const quoted = quoteSelection(activeSelection);
    setNote((current) => {
      const next = current.trim() ? `${current.trimEnd()}\n\n${quoted}` : quoted;
      return next.slice(0, 2000);
    });
  };

  const toggleCollection = (id: string) => {
    setSelectedCollectionIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  };

  const handleArchive = async () => {
    const normalized = normalizeUrlInput(urlInput);
    if (!isValidHttpUrl(normalized)) {
      setArchiveError('Paste a valid http(s) link to archive it.');
      return;
    }
    if (loading) return;

    const sameAsActive = Boolean(tabInfo.url && sameUrl(normalized, tabInfo.url));
    const input: SaveResourceInput = {
      url: normalized,
      ...(customKind ? { kind: customKind } : {}),
      ...(customTitle.trim() ? { title: customTitle.trim() } : {}),
      ...(sameAsActive && tabPreview ? { tabPreview } : {}),
      ...(selectedFolder ? { folderId: selectedFolder } : {}),
      ...(selectedTags.length > 0 ? { tags: selectedTags.slice(0, 10) } : {}),
      ...(note.trim() ? { note: note.trim().slice(0, 2000) } : {}),
      ...(sameAsActive && activeHints ? { pageMetadata: activeHints } : {}),
    };

    setLoading(true);
    setArchiveError(null);
    setCollectionNotice(null);
    try {
      const saved = await saveResource(session.token, input);
      const chosen = collections.filter(
        (collection) => selectedCollectionIds.includes(collection.id) && !collection.rules,
      );
      const warnings: string[] = [];
      for (const collection of chosen) {
        try {
          await addCollectionItem(session.token, collection.id, saved.id);
        } catch (error) {
          if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
            onUnauthorized();
            return;
          }
          warnings.push(collection.name);
        }
      }
      setSavedResource(saved);
      setCollectionNotice(
        warnings.length > 0
          ? `Saved, but could not add it to ${warnings.join(', ')}.`
          : null,
      );
      onSaved(saved, false, chosen.map((collection) => collection.id));
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401 || error.status === 403) {
          onUnauthorized();
          return;
        }
        if (error.status === 0) {
          try {
            await enqueuePendingSave(input);
            await sendToBackground({ type: 'PENDING_QUEUE_CHANGED' });
            setSavedResource(null);
            setQueuedTitle(input.title || preview?.title || hostLabel(normalized) || normalized);
            onSaved(
              {
                id: '',
                url: normalized,
                title: input.title || preview?.title || hostLabel(normalized) || normalized,
                description: '',
                resourceType: '',
                folderId: null,
                folder: null,
                tags: input.tags ?? [],
                isFavorite: false,
                isArchived: false,
                hasSnapshot: false,
                readingMinutes: 0,
                aiSummary: [],
                note: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              true,
              [],
            );
          } catch {
            setArchiveError('Arcivo is offline and the link could not be queued. Try again.');
          }
          return;
        }
      }
      setArchiveError(error instanceof Error ? error.message : 'Could not archive this link.');
    } finally {
      setLoading(false);
    }
  };

  const resetForAnother = () => {
    clearSavedState();
    setNote('');
    setSelectedTags([...settings.defaultTags]);
    setSelectedCollectionIds([]);
    handleUrlChange(tabInfo.url || '');
  };

  /* ---------------------------------------------------------------------- */
  /* Success / queued view                                                   */
  /* ---------------------------------------------------------------------- */

  if (isSuccessView) {
    const queued = Boolean(queuedTitle) && !savedResource;
    const title = savedResource?.title || queuedTitle || '';
    return (
      <div className="arcivo-animate-in flex flex-1 flex-col items-center justify-center gap-3 overflow-y-auto p-6 text-center arcivo-scroll">
        <span
          className={cx(
            'flex h-14 w-14 items-center justify-center rounded-2xl ring-1 ring-inset',
            queued
              ? 'bg-brand-coral-400/10 text-brand-coral-300 ring-brand-coral-400/25'
              : 'bg-brand-sage-400/15 text-brand-sage-200 ring-brand-sage-400/30',
          )}
        >
          {queued ? <WifiOff className="h-6 w-6" /> : <CheckCircle2 className="h-6 w-6" />}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white">
            {queued ? 'Queued for later' : 'Saved to Arcivo'}
          </p>
          <p className="mx-auto mt-1 line-clamp-2 max-w-[290px] text-[11px] leading-relaxed text-brand-ink-200">
            {title}
          </p>
          {savedResource?.folder && (
            <p className="mt-1 flex items-center justify-center gap-1 text-[10px] text-brand-ink-400">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: savedResource.folder.color }}
              />
              in {savedResource.folder.name}
            </p>
          )}
          {queued && (
            <p className="mx-auto mt-2 max-w-[280px] text-[10px] leading-relaxed text-brand-ink-400">
              Arcivo is offline. This link will sync automatically as soon as the API is reachable —
              you can also retry from Settings.
            </p>
          )}
        </div>
        {collectionNotice && (
          <p className="max-w-[280px] rounded-lg border border-brand-coral-400/20 bg-brand-coral-400/10 px-2.5 py-1.5 text-[10px] text-brand-coral-200">
            {collectionNotice}
          </p>
        )}
        {savedResource && savedResource.tags.length > 0 && (
          <div className="flex max-w-[280px] flex-wrap justify-center gap-1">
            {savedResource.tags.slice(0, 6).map((tag) => (
              <span key={tag} className="arcivo-chip">
                #{tag}
              </span>
            ))}
          </div>
        )}
        <div className="mt-2 flex w-full max-w-[290px] flex-col gap-2">
          {savedResource?.id && (
            <button
              type="button"
              onClick={() => onOpenLibrary(savedResource.id)}
              className="arcivo-btn-primary w-full"
            >
              <Library className="h-4 w-4" aria-hidden="true" /> View in Library
            </button>
          )}
          <button type="button" onClick={resetForAnother} className="arcivo-btn-secondary w-full">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Save another link
          </button>
          <a
            href={workspaceUrl}
            target="_blank"
            rel="noreferrer"
            className="arcivo-btn-ghost w-full"
          >
            Open workspace <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Save form                                                               */
  /* ---------------------------------------------------------------------- */

  const PreviewIcon = kindIcon(customKind || preview?.kind);
  const artwork = tabPreview || (!imageFailed && preview?.thumbnailUrl ? preview.thumbnailUrl : '');
  const metadataTitle =
    customTitle.trim() ||
    preview?.title ||
    (previewLoading
      ? 'Fetching link metadata…'
      : activeTabSelected && tabInfo.title
        ? tabInfo.title
        : 'Paste any link to preview its metadata');
  const duration =
    preview?.durationMinutes && preview.durationMinutes > 0
      ? durationLabel(preview.durationMinutes, preview.kind)
      : null;
  const isDuplicate = Boolean(preview?.duplicate);

  const toggleTag = (name: string) => {
    setSelectedTags((current) =>
      current.includes(name)
        ? current.filter((entry) => entry !== name)
        : current.length >= 10
          ? current
          : [...current, name],
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="arcivo-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4">
        {/* Link input */}
        <div>
          <Label
            icon={Link2}
            htmlFor="archive-link"
            action={
              tabInfo.url && isValidHttpUrl(tabInfo.url) && !activeTabSelected ? (
                <button
                  type="button"
                  onClick={useCurrentTab}
                  disabled={loading || capturing}
                  className="text-[10px] font-semibold text-brand-coral-300 underline-offset-2 hover:underline disabled:opacity-50"
                >
                  Use current tab
                </button>
              ) : activeTabSelected ? (
                <span className="flex items-center gap-1 text-[10px] text-brand-sage-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-sage-400" /> Active tab
                </span>
              ) : null
            }
          >
            Link to archive
          </Label>
          <div className="relative">
            <Globe
              className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-ink-400"
              aria-hidden="true"
            />
            <input
              id="archive-link"
              type="text"
              disabled={capturing || loading}
              value={urlInput}
              onChange={(event) => handleUrlChange(event.target.value)}
              placeholder="Paste any link — video, song, post, book…"
              spellCheck={false}
              autoCapitalize="none"
              className="arcivo-input pl-8"
            />
          </div>
          {activeTabSelected && tabInfo.id !== undefined && (
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="truncate text-[10px] text-brand-ink-400">
                {hostLabel(tabInfo.url) || 'Current page'}
              </span>
              <button
                type="button"
                disabled={capturing || loading}
                onClick={() => (tabPreview ? setTabPreview('') : void capture())}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[10px] font-semibold text-brand-ink-200 transition-colors hover:border-white/15 hover:text-white disabled:opacity-50"
              >
                {capturing ? (
                  <>
                    <Spinner className="h-3 w-3" /> Capturing…
                  </>
                ) : tabPreview ? (
                  <>
                    <X className="h-3 w-3" aria-hidden="true" /> Remove screenshot
                  </>
                ) : (
                  <>
                    <Camera className="h-3 w-3 text-brand-coral-300" aria-hidden="true" /> Attach
                    screenshot
                  </>
                )}
              </button>
            </div>
          )}
          {captureError && (
            <p className="mt-1 text-[10px] leading-relaxed text-brand-coral-300">{captureError}</p>
          )}
        </div>

        {/* Metadata preview card */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
          {artwork ? (
            <div className="relative h-36 w-full overflow-hidden bg-brand-ink-900">
              <img
                src={artwork}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className={cx(
                  'h-full w-full',
                  tabPreview ? 'object-cover object-top' : 'object-contain',
                )}
              />
              <span className="absolute left-2 top-2 rounded-md border border-white/15 bg-black/65 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur">
                {tabPreview ? 'Screenshot' : kindLabel(customKind || preview?.kind)}
              </span>
            </div>
          ) : null}
          <div className="flex items-start gap-2.5 p-3">
            {!artwork && (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-berry-600 to-brand-coral-500 text-white shadow-md shadow-brand-berry-950/40">
                {previewLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <PreviewIcon className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-xs font-semibold leading-snug text-brand-ink-50">
                {metadataTitle}
              </p>
              {(preview?.siteName || preview?.author || previewLoading) && (
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-brand-ink-300">
                  {previewLoading && (
                    <span className="flex items-center gap-1 text-brand-ink-300">
                      <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" /> Fetching
                      metadata…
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
                  <span className="rounded-full border border-brand-sage-400/25 bg-brand-sage-400/10 px-1.5 py-0.5 text-[9px] font-medium text-brand-sage-200">
                    {kindLabel(customKind || preview.kind, preview.resourceType)}
                  </span>
                  {duration && (
                    <span className="rounded-full border border-brand-coral-400/25 bg-brand-coral-400/10 px-1.5 py-0.5 text-[9px] font-medium text-brand-coral-200">
                      {duration}
                    </span>
                  )}
                  {preview.source === 'page' && (
                    <span className="flex items-center gap-1 text-[9px] text-brand-ink-400">
                      <Sparkles className="h-2.5 w-2.5 text-brand-coral-400" aria-hidden="true" />{' '}
                      Page metadata
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          {previewError && (
            <p className="border-t border-white/[0.06] px-3 py-2 text-[10px] leading-relaxed text-brand-coral-300">
              {previewError}
            </p>
          )}
          {preview?.duplicate && (
            <div
              className="flex items-center justify-between gap-2 border-t border-brand-coral-400/20 bg-brand-coral-400/[0.07] px-3 py-2 text-[10px] text-brand-coral-200"
              role="status"
            >
              <span className="min-w-0 truncate">
                Already archived{preview.duplicate.folder ? ` in ${preview.duplicate.folder}` : ''} ·{' '}
                {preview.duplicate.title}
              </span>
              <button
                type="button"
                onClick={() => onOpenLibrary(preview.duplicate?.id)}
                className="shrink-0 font-semibold underline underline-offset-2 hover:text-white"
              >
                Open
              </button>
            </div>
          )}
        </div>

        {/* Details */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label htmlFor="save-kind">Category</Label>
            <select
              id="save-kind"
              value={customKind}
              disabled={loading}
              onChange={(event) => setCustomKind(event.target.value as Category | '')}
              className="arcivo-select"
            >
              <option value="">
                Auto{preview ? ` · ${kindLabel(preview.kind, preview.resourceType)}` : ''}
              </option>
              {Object.entries(categories).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label
              htmlFor="save-folder"
              icon={Folder}
              action={
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setNewFolderOpen((open) => !open);
                    setFolderError(null);
                  }}
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-brand-coral-300 underline-offset-2 hover:underline disabled:opacity-50"
                >
                  {newFolderOpen ? 'Cancel' : '+ New'}
                </button>
              }
            >
              Folder
            </Label>
            <select
              id="save-folder"
              value={selectedFolder}
              disabled={loading}
              onChange={(event) => setSelectedFolder(event.target.value)}
              className="arcivo-select"
            >
              <option value="">No folder</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {newFolderOpen && (
          <div className="arcivo-animate-in space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newFolderName}
                disabled={creatingFolder}
                onChange={(event) => setNewFolderName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void handleCreateFolder();
                  }
                }}
                maxLength={60}
                placeholder="New folder name"
                aria-label="New folder name"
                className="arcivo-input flex-1 py-1.5 text-[11px]"
              />
              <button
                type="button"
                disabled={creatingFolder || !newFolderName.trim()}
                onClick={() => void handleCreateFolder()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand-sage-700 px-2.5 py-1.5 text-[10px] font-semibold text-white transition-colors hover:bg-brand-sage-600 disabled:cursor-not-allowed disabled:bg-brand-ink-700 disabled:text-brand-ink-300"
              >
                {creatingFolder ? <Spinner className="h-3 w-3" /> : <FolderPlus className="h-3 w-3" />}
                Create
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {FOLDER_COLORS.slice(0, 6).map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Folder color ${color}`}
                  aria-pressed={newFolderColor === color}
                  onClick={() => setNewFolderColor(color)}
                  className={cx(
                    'h-4 w-4 rounded-full ring-2 ring-offset-2 ring-offset-brand-ink-950 transition',
                    newFolderColor === color ? 'ring-white/70' : 'ring-transparent',
                  )}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            {folderError && <p className="text-[10px] text-brand-coral-300">{folderError}</p>}
          </div>
        )}

        <div>
          <Label icon={Tag} htmlFor="save-tags" action={<span className="text-[9.5px] text-brand-ink-400">{selectedTags.length}/10</span>}>
            Tags
          </Label>
          <TagEditor
            id="save-tags"
            value={selectedTags}
            onChange={setSelectedTags}
            suggestions={tags.map((tag) => tag.name)}
            placeholder="Type a tag and press Enter"
            disabled={loading}
          />
          {tags.length > 0 && selectedTags.length === 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {tags.slice(0, 6).map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.name)}
                  className="inline-flex items-center gap-0.5 rounded-full border border-white/[0.07] bg-white/[0.02] px-1.5 py-0.5 text-[9.5px] font-medium text-brand-ink-300 transition-colors hover:border-brand-sage-400/40 hover:text-brand-sage-200"
                >
                  <Plus className="h-2.5 w-2.5" aria-hidden="true" /> {tag.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <Label icon={Library}>Collections</Label>
          {collections.length === 0 ? (
            <p className="text-[10px] leading-relaxed text-brand-ink-400">
              No collections yet.{' '}
              <button
                type="button"
                onClick={onOpenCollections}
                className="font-semibold text-brand-coral-300 underline-offset-2 hover:underline"
              >
                Create one in the Collections tab
              </button>
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {collections.map((collection) => {
                const smart = Boolean(collection.rules);
                const active = selectedCollectionIds.includes(collection.id);
                return (
                  <button
                    key={collection.id}
                    type="button"
                    disabled={smart || loading}
                    aria-pressed={active}
                    onClick={() => toggleCollection(collection.id)}
                    title={smart ? 'Smart collections add items automatically' : collection.name}
                    className={cx(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors',
                      active
                        ? 'border-brand-sage-400/50 bg-brand-sage-400/15 text-brand-sage-100'
                        : 'border-white/10 bg-white/[0.03] text-brand-ink-300 hover:border-white/20 hover:text-brand-ink-100',
                      (smart || loading) && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: collection.color || '#96B49E' }}
                    />
                    <span className="max-w-[130px] truncate">{collection.name}</span>
                    {smart && <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />}
                    {active && <Check className="h-3 w-3" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <Label
            htmlFor="save-note"
            icon={FileText}
            action={
              activeSelection ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={insertSelection}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand-coral-300 underline-offset-2 hover:underline disabled:opacity-50"
                >
                  <Quote className="h-2.5 w-2.5" aria-hidden="true" /> Insert selection
                </button>
              ) : (
                <span className="text-[9.5px] text-brand-ink-400">{note.length}/2000</span>
              )
            }
          >
            Note
          </Label>
          <textarea
            id="save-note"
            rows={2}
            maxLength={2000}
            disabled={loading}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Add a quick thought, quote or reminder (optional)"
            className="arcivo-textarea"
          />
        </div>

        {archiveError && <ErrorBanner>{archiveError}</ErrorBanner>}
      </div>

      {/* Sticky save action */}
      <div className="border-t border-white/[0.06] bg-brand-ink-900/70 p-4">
        <button
          type="button"
          onClick={() => void handleArchive()}
          disabled={loading || capturing || !urlInput.trim() || isDuplicate}
          className="arcivo-btn-primary w-full py-2.5"
        >
          {loading ? (
            <>
              <Spinner className="h-4 w-4" /> Fetching metadata &amp; archiving…
            </>
          ) : isDuplicate ? (
            <>
              <Check className="h-4 w-4" aria-hidden="true" /> Already archived
            </>
          ) : (
            <>
              <Bookmark className="h-4 w-4" aria-hidden="true" /> Archive this link
            </>
          )}
        </button>
        <p className="mt-2 text-center text-[9.5px] text-brand-ink-400">
          Link + preview + source details are stored with this save
        </p>
      </div>
    </div>
  );
}
