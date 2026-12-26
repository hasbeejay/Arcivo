import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Inbox,
  Layers,
  Library,
  Music2,
  PlayCircle,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { isWatchable } from '../../../api/src/modules/scraper/catalog';
import {
  ApiError,
  createCollection,
  deleteCollection,
  removeCollectionItem,
} from '../lib/api';
import { hostLabel, relativeTime } from '../lib/metadata';
import { ACCENT_COLORS } from '../lib/theme';
import type {
  ExtensionCollection,
  ExtensionCollectionItem,
  StoredSession,
} from '../lib/types';
import { EmptyState, ErrorBanner, Label, Spinner, cx } from '../ui';

interface CollectionsTabProps {
  session: StoredSession;
  collections: ExtensionCollection[];
  onUnauthorized: () => void;
  onCollectionsChanged: () => Promise<void> | void;
  onOpenResource: (resourceId: string) => void;
  onGoLibrary: () => void;
}

function ItemThumb({ item }: { item: ExtensionCollectionItem }) {
  const kind = (item.resourceType || '').toLowerCase();
  const Icon = kind === 'music' || kind === 'podcast' ? Music2 : isWatchable(kind) ? PlayCircle : FileText;
  return (
    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-brand-berry-900/70 to-brand-coral-500/20 text-brand-coral-200 ring-1 ring-inset ring-white/[0.06]">
      <Icon className="h-4 w-4" aria-hidden="true" />
      {item.thumbnailUrl && (
        <img
          src={item.thumbnailUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  );
}

export function CollectionsTab({
  session,
  collections,
  onUnauthorized,
  onCollectionsChanged,
  onOpenResource,
  onGoLibrary,
}: CollectionsTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [listNotice, setListNotice] = useState<string | null>(null);

  const [creatingOpen, setCreatingOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<string>(ACCENT_COLORS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailNotice, setDetailNotice] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const selected = selectedId
    ? collections.find((collection) => collection.id === selectedId) ?? null
    : null;

  useEffect(() => {
    if (selectedId && !selected) {
      setSelectedId(null);
    }
  }, [selectedId, selected]);

  useEffect(() => {
    setDetailNotice(null);
    setDetailError(null);
    setConfirmDelete(false);
  }, [selectedId]);

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Give your collection a name.');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const created = await createCollection(session.token, {
        name: trimmed,
        description: description.trim() || undefined,
        color,
      });
      await onCollectionsChanged();
      setCreatingOpen(false);
      setName('');
      setDescription('');
      setColor(ACCENT_COLORS[0]);
      setListNotice(`Created “${created.name}”. Add saves from any save’s detail view.`);
      setSelectedId(created.id);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        onUnauthorized();
        return;
      }
      setFormError(error instanceof Error ? error.message : 'Could not create collection.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!selected || deleting) return;
    setDeleting(true);
    setDetailError(null);
    try {
      await deleteCollection(session.token, selected.id);
      const removedName = selected.name;
      setSelectedId(null);
      setListNotice(`Deleted collection “${removedName}”. Its saves are still in your library.`);
      await onCollectionsChanged();
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        onUnauthorized();
        return;
      }
      setDetailError(error instanceof Error ? error.message : 'Could not delete collection.');
      setDeleting(false);
    }
  };

  const handleRemoveItem = async (item: ExtensionCollectionItem) => {
    if (!selected || removingId) return;
    setRemovingId(item.id);
    setDetailError(null);
    setDetailNotice(null);
    try {
      await removeCollectionItem(session.token, selected.id, item.id);
      setDetailNotice(`Removed “${item.title}” from this collection.`);
      await onCollectionsChanged();
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        onUnauthorized();
        return;
      }
      setDetailError(error instanceof Error ? error.message : 'Could not remove this save.');
    } finally {
      setRemovingId(null);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Collection detail                                                       */
  /* ---------------------------------------------------------------------- */

  if (selected) {
    const smart = Boolean(selected.rules);
    const accent = selected.color || ACCENT_COLORS[0];
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setConfirmDelete(false);
            }}
            className="arcivo-btn-ghost -ml-1"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Collections
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            aria-label={`Delete collection ${selected.name}`}
            title="Delete collection"
            className="arcivo-icon-btn hover:bg-brand-berry-500/15 hover:text-brand-coral-200"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="arcivo-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {confirmDelete && (
            <div
              role="alertdialog"
              aria-label="Confirm delete collection"
              className="arcivo-animate-in rounded-2xl border border-brand-berry-500/35 bg-brand-berry-500/10 p-3"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-coral-300"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold text-white">
                    Delete “{selected.name}”?
                  </p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-brand-ink-300">
                    The collection is removed. Your {selected.count} saved link
                    {selected.count === 1 ? '' : 's'} stay in your library.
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
                  {deleting ? (
                    <Spinner className="h-3 w-3" />
                  ) : (
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  )}
                  Delete collection
                </button>
              </div>
            </div>
          )}

          <div className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-white/10"
              style={{ backgroundColor: `${accent}22`, color: accent }}
            >
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="truncate text-sm font-bold text-white">{selected.name}</h2>
                {smart && (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-brand-coral-400/30 bg-brand-coral-400/10 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wide text-brand-coral-200">
                    <Sparkles className="h-2.5 w-2.5" aria-hidden="true" /> Smart
                  </span>
                )}
              </div>
              {selected.description && (
                <p className="mt-1 text-[10.5px] leading-relaxed text-brand-ink-300">
                  {selected.description}
                </p>
              )}
              <p className="mt-1.5 text-[9.5px] text-brand-ink-400">
                {selected.count} save{selected.count === 1 ? '' : 's'}
                {selected.updatedAt ? ` · Updated ${relativeTime(selected.updatedAt)}` : ''}
              </p>
            </div>
          </div>

          {smart && (
            <p className="rounded-xl border border-brand-coral-400/20 bg-brand-coral-400/[0.06] px-3 py-2 text-[10px] leading-relaxed text-brand-coral-200">
              Smart collections update themselves from their rules. Manage rules in the Arcivo
              workspace.
            </p>
          )}

          {detailNotice && (
            <div className="flex items-start gap-2 rounded-xl border border-brand-sage-400/25 bg-brand-sage-400/10 px-3 py-2 text-[10.5px] leading-relaxed text-brand-sage-100">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-sage-300" aria-hidden="true" />
              <span className="min-w-0 flex-1">{detailNotice}</span>
            </div>
          )}
          {detailError && <ErrorBanner>{detailError}</ErrorBanner>}

          {selected.items.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title={smart ? 'No saves match this smart collection yet' : 'This collection is empty'}
              body={
                smart
                  ? 'Once a save matches its rules it will appear here automatically.'
                  : 'Open any save in your Library to add it to this collection, or tick it when saving a new link.'
              }
              action={
                !smart ? (
                  <button type="button" onClick={onGoLibrary} className="arcivo-btn-secondary">
                    <Library className="h-3.5 w-3.5" aria-hidden="true" /> Browse library
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-2">
              {selected.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-2 pr-1.5 transition-colors hover:border-white/[0.14] hover:bg-white/[0.045]"
                >
                  <button
                    type="button"
                    onClick={() => onOpenResource(item.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-0.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-brand-coral-300"
                  >
                    <ItemThumb item={item} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[11px] font-semibold leading-snug text-brand-ink-50">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[9.5px] text-brand-ink-400">
                        {hostLabel(item.url)}
                        {item.isFavorite ? ' · ★ Favorite' : ''}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenResource(item.id)}
                    aria-label={`Open ${item.title}`}
                    title="Open in library"
                    className="arcivo-icon-btn"
                  >
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </button>
                  {!smart && (
                    <button
                      type="button"
                      disabled={removingId === item.id}
                      onClick={() => void handleRemoveItem(item)}
                      aria-label={`Remove ${item.title} from ${selected.name}`}
                      title="Remove from collection"
                      className="arcivo-icon-btn hover:bg-brand-berry-500/15 hover:text-brand-coral-200"
                    >
                      {removingId === item.id ? (
                        <Spinner className="h-3 w-3" />
                      ) : (
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {selected.items.length > 0 && !smart && (
            <p className="pb-1 text-center text-[9.5px] leading-relaxed text-brand-ink-400">
              Use × to take a save out of this collection — the save stays in your library.
            </p>
          )}
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Collections list                                                        */
  /* ---------------------------------------------------------------------- */

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5">
        <div>
          <h2 className="text-[12px] font-bold text-white">Collections</h2>
          <p className="text-[9.5px] text-brand-ink-400">Group related saves into playlists for the web</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreatingOpen((open) => !open);
            setFormError(null);
          }}
          className={cx(
            'shrink-0',
            creatingOpen ? 'arcivo-btn-secondary py-1.5' : 'arcivo-btn-primary px-3 py-1.5',
          )}
        >
          {creatingOpen ? (
            <>
              <X className="h-3 w-3" aria-hidden="true" /> Cancel
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New
            </>
          )}
        </button>
      </div>

      <div className="arcivo-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {creatingOpen && (
          <div className="arcivo-animate-in space-y-2.5 rounded-2xl border border-white/[0.09] bg-white/[0.035] p-3.5">
            <div>
              <Label htmlFor="collection-name">Name</Label>
              <input
                id="collection-name"
                type="text"
                autoFocus
                maxLength={80}
                value={name}
                disabled={submitting}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void handleCreate();
                  }
                }}
                placeholder="e.g. Weekend reads"
                className="arcivo-input"
              />
            </div>
            <div>
              <Label htmlFor="collection-description">Description (optional)</Label>
              <input
                id="collection-description"
                type="text"
                maxLength={240}
                value={description}
                disabled={submitting}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What belongs in this collection?"
                className="arcivo-input"
              />
            </div>
            <div>
              <Label>Color</Label>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {ACCENT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Collection color ${hex}`}
                    aria-pressed={color === hex}
                    onClick={() => setColor(hex)}
                    className={cx(
                      'flex h-6 w-6 items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-brand-ink-950 transition',
                      color === hex ? 'ring-white/75' : 'ring-transparent hover:ring-white/25',
                    )}
                    style={{ backgroundColor: hex }}
                  >
                    {color === hex && (
                      <Check className="h-3 w-3 text-brand-ink-950" strokeWidth={3} aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            </div>
            {formError && <ErrorBanner>{formError}</ErrorBanner>}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setCreatingOpen(false);
                  setFormError(null);
                }}
                className="arcivo-btn-secondary py-2"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || !name.trim()}
                onClick={() => void handleCreate()}
                className="arcivo-btn-primary px-3.5 py-2"
              >
                {submitting ? (
                  <>
                    <Spinner className="h-3.5 w-3.5" /> Creating…
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Create collection
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {listNotice && (
          <div className="flex items-start gap-2 rounded-xl border border-brand-sage-400/25 bg-brand-sage-400/10 px-3 py-2 text-[10.5px] leading-relaxed text-brand-sage-100">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-sage-300" aria-hidden="true" />
            <span className="min-w-0 flex-1">{listNotice}</span>
            <button
              type="button"
              onClick={() => setListNotice(null)}
              aria-label="Dismiss notice"
              className="shrink-0 rounded p-0.5 text-brand-sage-300/80 hover:text-white"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {collections.length === 0 ? (
          !creatingOpen && (
            <EmptyState
              icon={Layers}
              title="No collections yet"
              body="Group saves into collections like “Weekend reads” or “Recipes to try” — then tick them when saving links."
              action={
                <button
                  type="button"
                  onClick={() => setCreatingOpen(true)}
                  className="arcivo-btn-primary px-3.5 py-2"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Create your first collection
                </button>
              }
            />
          )
        ) : (
          <div className="space-y-2">
            {collections.map((collection) => {
              const accent = collection.color || ACCENT_COLORS[0];
              const smart = Boolean(collection.rules);
              return (
                <button
                  key={collection.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(collection.id);
                    setListNotice(null);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-2.5 text-left transition-colors hover:border-white/[0.15] hover:bg-white/[0.045]"
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-white/10"
                    style={{ backgroundColor: `${accent}22`, color: accent }}
                  >
                    <Layers className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[11.5px] font-semibold text-brand-ink-50">
                        {collection.name}
                      </span>
                      {smart && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-brand-coral-400/30 bg-brand-coral-400/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-brand-coral-200">
                          <Sparkles className="h-2 w-2" aria-hidden="true" /> Smart
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 line-clamp-1 block text-[10px] text-brand-ink-400">
                      {collection.description || `${collection.count} save${collection.count === 1 ? '' : 's'}`}
                    </span>
                    {collection.description && (
                      <span className="mt-0.5 block text-[9px] text-brand-ink-400">
                        {collection.count} save{collection.count === 1 ? '' : 's'}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-brand-ink-400" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
