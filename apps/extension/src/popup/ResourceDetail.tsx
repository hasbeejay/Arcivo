import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ExternalLink,
  FileText,
  Folder,
  Library,
  Loader2,
  Music2,
  PlayCircle,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { categories, isWatchable, type Category } from '../../../api/src/modules/scraper/catalog';
import {
  ApiError,
  addCollectionItem,
  deleteResource,
  fetchResource,
  refreshResourceMetadata,
  removeCollectionItem,
  updateResource,
} from '../lib/api';
import { openExternalUrl } from '../lib/browser';
import {
  hostLabel,
  kindLabel,
  parseTags,
  readTimeLabel,
  relativeTime,
  resourceKind,
} from '../lib/metadata';
import type {
  ExtensionCollection,
  ExtensionFolder,
  ExtensionTag,
  LibraryResource,
  StoredSession,
} from '../lib/types';
import { ErrorBanner, Label, Spinner, cx } from '../ui';
import { TagEditor } from '../components/TagEditor';

interface ResourceDetailProps {
  session: StoredSession;
  resourceId: string;
  folders: ExtensionFolder[];
  tags: ExtensionTag[];
  collections: ExtensionCollection[];
  onBack: () => void;
  onUnauthorized: () => void;
  onResourceChanged: (resource: LibraryResource) => void;
  onResourceDeleted: (id: string) => void;
  onCollectionsChanged: () => Promise<void> | void;
}

interface DraftState {
  title: string;
  description: string;
  kind: Category | 'general';
  folderId: string;
  tags: string[];
  note: string;
}

function draftFromResource(resource: LibraryResource): DraftState {
  return {
    title: resource.title ?? '',
    description: resource.description ?? '',
    kind: resourceKind(resource.resourceType),
    folderId: resource.folderId ?? '',
    tags: parseTags(resource.tags ?? []),
    note: resource.note?.body ?? '',
  };
}

function sameDraft(a: DraftState, b: DraftState): boolean {
  return (
    a.title.trim() === b.title.trim() &&
    a.description.trim() === b.description.trim() &&
    a.kind === b.kind &&
    a.folderId === b.folderId &&
    a.tags.join(',') === b.tags.join(',') &&
    a.note.trim() === b.note.trim()
  );
}

function ResourceTypeIcon({ resourceType, className }: { resourceType: string; className?: string }) {
  const kind = resourceKind(resourceType);
  if (kind === 'music' || kind === 'podcast') return <Music2 className={className} aria-hidden="true" />;
  if (kind !== 'general' && isWatchable(kind)) return <PlayCircle className={className} aria-hidden="true" />;
  return <FileText className={className} aria-hidden="true" />;
}

export function ResourceDetail({
  session,
  resourceId,
  folders,
  tags,
  collections,
  onBack,
  onUnauthorized,
  onResourceChanged,
  onResourceDeleted,
  onCollectionsChanged,
}: ResourceDetailProps) {
  const [resource, setResource] = useState<LibraryResource | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const [draft, setDraft] = useState<DraftState>({
    title: '',
    description: '',
    kind: 'general',
    folderId: '',
    tags: [],
    note: '',
  });
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [collectionBusy, setCollectionBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleAuthError = useCallback(
    (error: unknown): boolean => {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        onUnauthorized();
        return true;
      }
      return false;
    },
    [onUnauthorized],
  );

  const loadResource = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await fetchResource(session.token, resourceId);
      setResource(next);
      setDraft(draftFromResource(next));
      setImageFailed(false);
      setConfirmDelete(false);
    } catch (error) {
      if (handleAuthError(error)) return;
      setLoadError(error instanceof Error ? error.message : 'Could not load this save.');
    } finally {
      setLoading(false);
    }
  }, [handleAuthError, resourceId, session.token]);

  useEffect(() => {
    void loadResource();
  }, [loadResource]);

  useEffect(() => {
    setNotice(null);
    setActionError(null);
  }, [resourceId]);

  const originalDraft = useMemo(
    () => (resource ? draftFromResource(resource) : null),
    [resource],
  );
  const isDirty = Boolean(originalDraft && !sameDraft(draft, originalDraft));

  const patchDraft = (patch: Partial<DraftState>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setNotice(null);
  };

  const handleSave = async () => {
    if (!resource || saving) return;
    const title = draft.title.trim();
    if (!title) {
      setActionError('Title cannot be empty.');
      return;
    }
    const cleanedTags = parseTags(draft.tags);
    if (cleanedTags.length !== draft.tags.length) {
      setDraft((current) => ({ ...current, tags: cleanedTags }));
    }
    setSaving(true);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await updateResource(session.token, resource.id, {
        title,
        description: draft.description.trim(),
        kind: draft.kind,
        folderId: draft.folderId || null,
        tags: cleanedTags,
        note: draft.note,
      });
      setResource(updated);
      setDraft(draftFromResource(updated));
      setNotice('Changes saved.');
      onResourceChanged(updated);
    } catch (error) {
      if (handleAuthError(error)) return;
      setActionError(error instanceof Error ? error.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleFavorite = async () => {
    if (!resource || favoriteBusy) return;
    setFavoriteBusy(true);
    setActionError(null);
    setNotice(null);
    const nextFavorite = !resource.isFavorite;
    try {
      const updated = await updateResource(session.token, resource.id, {
        isFavorite: nextFavorite,
      });
      setResource(updated);
      setNotice(nextFavorite ? 'Added to favorites.' : 'Removed from favorites.');
      onResourceChanged(updated);
    } catch (error) {
      if (handleAuthError(error)) return;
      setActionError(error instanceof Error ? error.message : 'Could not update favorite.');
    } finally {
      setFavoriteBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!resource || refreshing) return;
    setRefreshing(true);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await refreshResourceMetadata(session.token, resource.id);
      setResource(updated);
      // Keep unsaved edits if the user is mid-edit; otherwise refresh the form.
      if (!isDirty) setDraft(draftFromResource(updated));
      setNotice('Metadata refreshed from the page.');
      onResourceChanged(updated);
    } catch (error) {
      if (handleAuthError(error)) return;
      setActionError(error instanceof Error ? error.message : 'Could not refresh metadata.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleDelete = async () => {
    if (!resource || deleting) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteResource(session.token, resource.id);
      onResourceDeleted(resource.id);
    } catch (error) {
      if (handleAuthError(error)) return;
      setActionError(error instanceof Error ? error.message : 'Could not delete this save.');
      setDeleting(false);
    }
  };

  const toggleCollection = async (collection: ExtensionCollection) => {
    if (!resource || collectionBusy || collection.rules) return;
    const included = collection.items.some((item) => item.id === resource.id);
    setCollectionBusy(collection.id);
    setActionError(null);
    setNotice(null);
    try {
      if (included) {
        await removeCollectionItem(session.token, collection.id, resource.id);
      } else {
        await addCollectionItem(session.token, collection.id, resource.id);
      }
      await onCollectionsChanged();
      setNotice(included ? `Removed from ${collection.name}.` : `Added to ${collection.name}.`);
    } catch (error) {
      if (handleAuthError(error)) return;
      setActionError(
        error instanceof Error ? error.message : 'Could not update collection membership.',
      );
    } finally {
      setCollectionBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-16 text-brand-ink-300">
        <Loader2 className="h-5 w-5 animate-spin text-brand-coral-300" aria-hidden="true" />
        <span className="text-[11px]">Loading save…</span>
      </div>
    );
  }

  if (loadError || !resource) {
    return (
      <div className="flex flex-1 flex-col p-4">
        <button type="button" onClick={onBack} className="arcivo-btn-ghost mb-3 self-start">
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to library
        </button>
        <ErrorBanner
          action={
            <button
              type="button"
              onClick={() => void loadResource()}
              className="font-semibold underline underline-offset-2 hover:text-white"
            >
              Retry
            </button>
          }
        >
          {loadError || 'This save could not be found.'}
        </ErrorBanner>
      </div>
    );
  }

  const host = hostLabel(resource.url);
  const time = readTimeLabel(resource.readingMinutes, resource.durationMinutes, draft.kind);
  const artwork = !imageFailed ? resource.thumbnailUrl : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Detail top bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
        <button type="button" onClick={onBack} className="arcivo-btn-ghost -ml-1">
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Library
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleFavorite()}
            disabled={favoriteBusy}
            aria-label={resource.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            aria-pressed={resource.isFavorite}
            title={resource.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className={cx(
              'arcivo-icon-btn',
              resource.isFavorite && 'text-brand-coral-300 hover:text-brand-coral-200',
            )}
          >
            {favoriteBusy ? (
              <Spinner className="h-3.5 w-3.5" />
            ) : (
              <Star
                className="h-4 w-4"
                fill={resource.isFavorite ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => openExternalUrl(resource.url)}
            aria-label="Open original link"
            title="Open original link"
            className="arcivo-icon-btn"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            aria-label="Delete save"
            title="Delete save"
            className="arcivo-icon-btn hover:bg-brand-berry-500/15 hover:text-brand-coral-200"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="arcivo-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4">
        {confirmDelete && (
          <div
            role="alertdialog"
            aria-label="Confirm delete"
            className="arcivo-animate-in rounded-2xl border border-brand-berry-500/35 bg-brand-berry-500/10 p-3"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-coral-300" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-semibold text-white">Move this save to the recycle bin?</p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-brand-ink-300">
                  It will be removed from your library, collections and workspace sync. You can restore it
                  from the recycle bin in the Arcivo workspace.
                </p>
              </div>
            </div>
            <div className="mt-2.5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="arcivo-btn-secondary py-1.5"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-berry-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-brand-berry-500 disabled:opacity-60"
              >
                {deleting ? <Spinner className="h-3 w-3" /> : <Trash2 className="h-3 w-3" aria-hidden="true" />}
                Move to recycle bin
              </button>
            </div>
          </div>
        )}

        {/* Hero */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
          {artwork ? (
            <div className="relative h-36 w-full overflow-hidden bg-brand-ink-900">
              <img
                src={artwork}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="h-full w-full object-cover"
              />
              <span className="absolute left-2 top-2 rounded-md border border-white/15 bg-black/65 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur">
                {kindLabel(draft.kind, resource.resourceType)}
              </span>
            </div>
          ) : null}
          <div className="flex items-start gap-2.5 p-3">
            {!artwork && (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-berry-600 to-brand-coral-500 text-white shadow-md shadow-brand-berry-950/40">
                <ResourceTypeIcon resourceType={resource.resourceType} className="h-4.5 w-4.5" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-[13px] font-bold leading-snug text-white">
                {resource.title}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-brand-ink-300">
                {resource.faviconUrl && (
                  <img
                    src={resource.faviconUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                    className="h-3 w-3 rounded-sm"
                  />
                )}
                {resource.siteName && <span>{resource.siteName}</span>}
                {resource.author && <span className="truncate">· {resource.author}</span>}
                {host && <span className="truncate">· {host}</span>}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border border-brand-sage-400/25 bg-brand-sage-400/10 px-1.5 py-0.5 text-[9px] font-medium text-brand-sage-200">
                  {kindLabel(undefined, resource.resourceType)}
                </span>
                {time && (
                  <span className="rounded-full border border-brand-coral-400/25 bg-brand-coral-400/10 px-1.5 py-0.5 text-[9px] font-medium text-brand-coral-200">
                    {time}
                  </span>
                )}
                {resource.isFavorite && (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-brand-coral-400/25 bg-brand-coral-400/10 px-1.5 py-0.5 text-[9px] font-medium text-brand-coral-200">
                    <Star className="h-2.5 w-2.5" fill="currentColor" aria-hidden="true" /> Favorite
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-3 py-2 text-[10px] text-brand-ink-400">
            <button
              type="button"
              onClick={() => openExternalUrl(resource.url)}
              className="flex min-w-0 flex-1 items-center gap-1 truncate text-left text-brand-ink-300 transition-colors hover:text-brand-coral-200"
              title={resource.url}
            >
              <span className="truncate">{resource.url}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 font-semibold text-brand-ink-300 transition-colors hover:bg-white/[0.05] hover:text-brand-ink-50 disabled:opacity-60"
            >
              {refreshing ? (
                <Spinner className="h-3 w-3" />
              ) : (
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
              )}
              {refreshing ? 'Refreshing…' : 'Refresh metadata'}
            </button>
          </div>
        </div>

        {notice && (
          <div className="flex items-start gap-2 rounded-xl border border-brand-sage-400/25 bg-brand-sage-400/10 px-3 py-2 text-[10.5px] leading-relaxed text-brand-sage-100">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-sage-300" aria-hidden="true" />
            <span className="min-w-0 flex-1">{notice}</span>
          </div>
        )}
        {actionError && <ErrorBanner>{actionError}</ErrorBanner>}

        {resource.description && !isDirty && (
          <p className="text-[10.5px] leading-relaxed text-brand-ink-300">{resource.description}</p>
        )}

        {/* Editable fields */}
        <div>
          <Label htmlFor="detail-title">Title</Label>
          <input
            id="detail-title"
            type="text"
            maxLength={300}
            value={draft.title}
            disabled={saving}
            onChange={(event) => patchDraft({ title: event.target.value })}
            className="arcivo-input"
          />
        </div>

        <div>
          <Label htmlFor="detail-description">Description</Label>
          <textarea
            id="detail-description"
            rows={2}
            maxLength={1200}
            value={draft.description}
            disabled={saving}
            onChange={(event) => patchDraft({ description: event.target.value })}
            placeholder="What is this link about?"
            className="arcivo-textarea"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label htmlFor="detail-kind">Category</Label>
            <select
              id="detail-kind"
              value={draft.kind}
              disabled={saving}
              onChange={(event) => patchDraft({ kind: event.target.value as Category | 'general' })}
              className="arcivo-select"
            >
              <option value="general">Link</option>
              {Object.entries(categories).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="detail-folder" icon={Folder}>
              Folder
            </Label>
            <select
              id="detail-folder"
              value={draft.folderId}
              disabled={saving}
              onChange={(event) => patchDraft({ folderId: event.target.value })}
              className="arcivo-select"
            >
              <option value="">No folder</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
              {draft.folderId && !folders.some((folder) => folder.id === draft.folderId) && (
                <option value={draft.folderId}>Current folder</option>
              )}
            </select>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="arcivo-label">
              <Tag className="h-3.5 w-3.5 text-brand-coral-400" aria-hidden="true" /> Tags
            </span>
            <span className="text-[9.5px] text-brand-ink-400">{draft.tags.length}/10</span>
          </div>
          <TagEditor
            value={draft.tags}
            onChange={(next) => patchDraft({ tags: next })}
            suggestions={tags.map((tag) => tag.name)}
            placeholder="Add a tag and press Enter"
            disabled={saving}
          />
        </div>

        <div>
          <Label
            htmlFor="detail-note"
            icon={FileText}
            action={<span className="text-[9.5px] text-brand-ink-400">{draft.note.length}/2000</span>}
          >
            Note
          </Label>
          <textarea
            id="detail-note"
            rows={3}
            maxLength={2000}
            value={draft.note}
            disabled={saving}
            onChange={(event) => patchDraft({ note: event.target.value })}
            placeholder="Add a note to this save…"
            className="arcivo-textarea"
          />
          {originalDraft?.note && !draft.note.trim() && (
            <p className="mt-1 text-[9.5px] leading-relaxed text-brand-coral-300">
              Clearing the note and saving moves it to the recycle bin.
            </p>
          )}
        </div>

        {/* Collections */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="arcivo-label">
              <Library className="h-3.5 w-3.5 text-brand-coral-400" aria-hidden="true" /> Collections
            </span>
            <span className="text-[9.5px] text-brand-ink-400">Tap to toggle</span>
          </div>
          {collections.length === 0 ? (
            <p className="text-[10px] leading-relaxed text-brand-ink-400">
              No collections yet. Create one from the Collections tab, then add this save to it.
            </p>
          ) : (
            <div className="space-y-1.5">
              {collections.map((collection) => {
                const smart = Boolean(collection.rules);
                const included = collection.items.some((item) => item.id === resource.id);
                const busy = collectionBusy === collection.id;
                return (
                  <button
                    key={collection.id}
                    type="button"
                    disabled={smart || busy}
                    aria-pressed={included}
                    onClick={() => void toggleCollection(collection)}
                    title={smart ? 'Smart collections manage their own membership' : collection.name}
                    className={cx(
                      'flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors',
                      included
                        ? 'border-brand-sage-400/35 bg-brand-sage-400/10'
                        : 'border-white/[0.07] bg-white/[0.02] hover:border-white/15',
                      (smart || busy) && 'cursor-not-allowed opacity-60',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: collection.color || '#96B49E' }}
                      />
                      <span className="truncate text-[11px] font-medium text-brand-ink-100">
                        {collection.name}
                      </span>
                      {smart && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-white/10 px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide text-brand-ink-400">
                          <Sparkles className="h-2.5 w-2.5" aria-hidden="true" /> Smart
                        </span>
                      )}
                    </span>
                    <span
                      className={cx(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors',
                        included
                          ? 'border-brand-sage-400 bg-brand-sage-500 text-brand-ink-950'
                          : 'border-white/15 bg-transparent text-transparent',
                      )}
                    >
                      {busy ? (
                        <Loader2 className="h-2.5 w-2.5 animate-spin text-brand-ink-200" aria-hidden="true" />
                      ) : included ? (
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                      ) : (
                        <Plus className="h-2.5 w-2.5" aria-hidden="true" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <p className="pb-1 text-[9.5px] text-brand-ink-400">
          Saved {relativeTime(resource.createdAt)}
          {resource.hasSnapshot ? ' · Content snapshot stored' : ''}
        </p>
      </div>

      {/* Sticky edit footer */}
      <div className="flex items-center gap-2 border-t border-white/[0.06] bg-brand-ink-900/70 p-3.5">
        {isDirty && (
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              if (originalDraft) setDraft(originalDraft);
              setActionError(null);
              setNotice(null);
            }}
            className="arcivo-btn-secondary py-2.5"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" /> Discard
          </button>
        )}
        <button
          type="button"
          disabled={!isDirty || saving}
          onClick={() => void handleSave()}
          className="arcivo-btn-primary flex-1 py-2.5"
        >
          {saving ? (
            <>
              <Spinner className="h-4 w-4" /> Saving…
            </>
          ) : (
            <>
              <Check className="h-4 w-4" aria-hidden="true" /> {isDirty ? 'Save changes' : 'Saved'}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
