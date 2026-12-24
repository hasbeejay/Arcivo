import { Trail } from './Trail';
import { isWatchable, watchLabels, type WatchStatus } from '../../data/workspace';
import { FridayButton } from '../../desktop/Friday';
import { ResourceEditor } from './ResourceEditor';
import { ResourceCover } from './ResourceCover';
import type { UpdateResourceInput } from '../../lib/resources';
import { apiErrorMessage } from '../../lib/api';
import { useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Check,
  Clock,
  ExternalLink,
  Folder as FolderIcon,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Pencil,
  Trash2,
  Star,
  StickyNote,
  X,
} from 'lucide-react';
import {
  kindMeta,
  resourceTimeLabel,
  safeHostname,
  timeAgo,
  type WorkspaceFolder,
  type WorkspaceResource,
} from '../../data/workspace';

interface ResourceDrawerProps {
  confirmDelete?: boolean;
  library: WorkspaceResource[];
  onRelated: (id: string) => void;
  onAttach: (name: string, seasonUrl?: string) => void;
  resource: WorkspaceResource | null;
  folder?: WorkspaceFolder;
  folders: WorkspaceFolder[];
  onUpdate: (id: string, changes: UpdateResourceInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onRefreshMetadata?: (id: string) => Promise<void>;
}

export function ResourceDrawer({
  confirmDelete = false,
  library, onRelated, onAttach,
  resource,
  folder,
  folders,
  onUpdate,
  onDelete,
  onClose,
  onToggleFavorite,
  onRefreshMetadata,
}: ResourceDrawerProps) {
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const copyTimer = useRef<number | null>(null);

  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view');
  const [focusNote, setFocusNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const panel = useRef<HTMLElement>(null);
  const dismiss = () => {
    if (busy) return;
    setError('');
    if (mode === 'view' || confirmDelete) onClose();
    else setMode('view');
  };

  const submit = async (changes?: UpdateResourceInput) => {
    if (!resource || busy) return;
    setBusy(true);
    setError('');
    try {
      if (changes) await onUpdate(resource.id, changes);
      else await onDelete(resource.id);
      setMode('view');
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  useLayoutEffect(() => {
    if (!resource) return;
    const previous = document.activeElement;
    panel.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [resource?.id]);

  useLayoutEffect(() => {
    if (mode !== 'edit' || !focusNote) panel.current?.scrollTo(0, 0);
    if (mode !== 'edit') panel.current?.focus();
  }, [mode, focusNote]);

  useLayoutEffect(() => {
    panel.current?.scrollTo(0, 0);
    setMode(confirmDelete ? 'delete' : 'view');
    setError('');
    setCopied(false);
    setRefreshError('');
    setRefreshing(false);
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    };
  }, [resource?.id, confirmDelete]);

  const meta = resource ? kindMeta[resource.kind] : null;

  const copyLink = async () => {
    if (!resource) return;
    try {
      await navigator.clipboard.writeText(resource.url);
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const refreshMetadata = async () => {
    if (!resource || !onRefreshMetadata || refreshing) return;
    setRefreshing(true);
    setRefreshError('');
    try {
      await onRefreshMetadata(resource.id);
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : 'Could not refresh metadata.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <AnimatePresence>
      {resource && meta && (
        <motion.div
          key="resource-drawer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[80] flex justify-end">
          <div
            aria-hidden="true"
            onClick={dismiss}
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm dark:bg-black/60"
          />

          <motion.aside
            ref={panel}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape') dismiss();
              if (event.key !== 'Tab') return;
              const items = Array.from(
                event.currentTarget.querySelectorAll<HTMLElement>(
                  'button:enabled, a[href], input:enabled, textarea:enabled, select:enabled',
                ),
              );
              const index = items.indexOf(document.activeElement as HTMLElement);
              if (index < 0 || (event.shiftKey ? index === 0 : index === items.length - 1)) {
                event.preventDefault();
                items[event.shiftKey ? items.length - 1 : 0]?.focus();
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="resource-drawer-title"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 34 }}
            className="relative flex h-full w-full max-w-md select-text break-words outline-none flex-col overflow-y-auto border-l border-app-border/10 bg-app-panel/95 shadow-2xl backdrop-blur-2xl">
            <div
              className={`group relative shrink-0 overflow-hidden bg-gradient-to-tr p-4 motion-safe:transition-[height] motion-safe:duration-300 ${mode === 'view' ? 'h-48' : 'h-24'} ${meta.gradient}`}>
              <ResourceCover resource={resource} />
              <div className="relative flex items-start justify-between">
                <span className="rounded-md border border-white/20 bg-black/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-white backdrop-blur-md">
                  {meta.label}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={mode !== 'view' || refreshing}
                    onClick={() => onToggleFavorite(resource.id)}
                    aria-label={resource.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                    aria-pressed={resource.isFavorite}
                    className="rounded-lg border border-white/15 bg-black/25 p-1.5 text-white/90 backdrop-blur-md transition-colors hover:bg-black/35">
                    <Star
                      className={`h-3.5 w-3.5 ${resource.isFavorite ? 'fill-brand-cream-200 text-brand-cream-200' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={dismiss}
                    aria-label={mode === 'view' ? 'Close details' : 'Cancel'}
                    className="rounded-lg border border-white/15 bg-black/25 p-1.5 text-white/90 backdrop-blur-md transition-colors hover:bg-black/35">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="absolute inset-x-4 bottom-2 flex items-center gap-2">
                <span className="flex items-center gap-1 rounded-md border border-white/15 bg-black/25 px-1.5 py-0.5 font-mono text-[9px] text-white/90 backdrop-blur-md">
                  {resource.faviconUrl && (
                    <img
                      src={resource.faviconUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                      }}
                      className="h-2.5 w-2.5 rounded-sm"
                    />
                  )}
                  {resource.siteName || safeHostname(resource.url)}
                </span>
                {resource.hasSnapshot && (
                  <span className="flex items-center gap-1 rounded-md border border-white/15 bg-black/25 px-1.5 py-0.5 text-[9px] text-white/90 backdrop-blur-md">
                    <ShieldCheck className="h-2.5 w-2.5" /> Reader copy kept
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 p-5 sm:p-6">
              {mode !== 'view' ? (
                <>
                  <h2
                    id="resource-drawer-title"
                    className="mb-4 text-xl font-bold tracking-tight text-app-text">
                    {mode === 'edit' ? 'Edit link' : 'Delete this link?'}
                  </h2>
                  {mode === 'edit' ? (
                    <ResourceEditor
                      focusNote={focusNote}
                      resource={resource}
                      folders={folders}
                      busy={busy}
                      onCancel={dismiss}
                      onSave={submit}
                    />
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-4 text-sm text-app-muted">
                      <p className="font-semibold text-app-text">{resource.title}</p>
                      <p>
                        This permanently removes the link from your archive and all collections. Linked
                        notes stay in Notes.
                      </p>
                      <div className="flex gap-3">
                        <button
                          disabled={busy}
                          className="rounded-xl border border-app-border/15 px-4 py-2"
                          onClick={dismiss}>
                          Cancel
                        </button>
                        <button
                          disabled={busy}
                          className="rounded-xl bg-rose-600 px-4 py-2 font-semibold text-white hover:bg-rose-700"
                          onClick={() => void submit()}>
                          {busy ? 'Deleting…' : 'Delete permanently'}
                        </button>
                      </div>
                    </motion.div>
                  )}
                  {error && (
                    <p role="alert" className="mt-3 text-xs text-rose-500">
                      {error}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-app-subtle">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />{' '}
                      {resourceTimeLabel(
                        resource.kind,
                        resource.readingMinutes,
                        resource.durationMinutes,
                      )}
                    </span>
                    <span className="h-1 w-1 rounded-full bg-app-border/30" />
                    <span>Saved {timeAgo(resource.createdAt)}</span>
                    {resource.author && (
                      <>
                        <span className="h-1 w-1 rounded-full bg-app-border/30" />
                        <span className="max-w-[180px] truncate">{resource.author}</span>
                      </>
                    )}
                    {folder && (
                      <>
                        <span className="h-1 w-1 rounded-full bg-app-border/30" />
                        <span className="flex items-center gap-1">
                          <FolderIcon className="h-3 w-3" style={{ color: folder.color }} />
                          {folder.name}
                        </span>
                      </>
                    )}
                  </div>

                  <h2
                    id="resource-drawer-title"
                    className="mt-2.5 text-xl font-extrabold leading-snug tracking-tight text-app-text">
                    {resource.title}
                  </h2>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-app-muted">
                    {resource.description}
                  </p>

                  {isWatchable(resource.kind) && (
                    <div className="mt-4">
                      <div role="group" aria-label="Watch status" className="flex gap-1 rounded-xl bg-app-hover/5 p-1">
                        {Object.entries(watchLabels).map(([value,label]) => (
                          <button key={value} aria-pressed={resource.watchStatus === value} disabled={busy || refreshing}
                            title={resource.watchStatus === value ? 'Clear watch status' : label}
                            onClick={() => void submit({ watchStatus: resource.watchStatus === value ? null : value as WatchStatus })}
                            className="flex-1 rounded-lg py-2 text-xs font-semibold text-app-muted hover:bg-app-card/50 aria-pressed:bg-app-card aria-pressed:text-app-accent aria-pressed:shadow-sm">
                            {label}
                          </button>
                        ))}
                      </div>

                    </div>
                  )}
                  <div className="mt-4 flex items-center gap-2">
                    <a
                      href={resource.url}
                      target="_blank"
                      rel="noreferrer"
                      className="sheen group inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-berry-600 via-brand-berry-500 to-brand-coral-500 px-3 py-2.5 text-[12px] font-semibold text-white shadow-lg shadow-brand-berry-600/25 transition-all hover:-translate-y-0.5 hover:shadow-brand-berry-600/40">
                      Open original
                      <ExternalLink className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </a>
                    <button
                      type="button"
                      onClick={copyLink}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-app-border/10 bg-app-hover/5 px-3 py-2.5 text-[12px] font-semibold text-app-muted transition-colors hover:bg-app-hover/10 hover:text-app-text">
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Bookmark className="h-3.5 w-3.5" />
                      )}
                      {copied ? 'Copied' : 'Copy link'}
                    </button>
                  </div>

                  <div className="mt-3 flex items-center gap-2 text-xs font-semibold">
                    <button
                      disabled={refreshing}
                      onClick={() => {
                        setFocusNote(false);
                        setMode('edit');
                      }}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-app-border/15 py-2.5 text-app-text hover:bg-app-hover/10">
                      <Pencil size={14} /> Edit link
                    </button>
                    <button
                      disabled={refreshing}
                      onClick={() => setMode('delete')}
                      className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-rose-600 hover:bg-rose-500/10 dark:text-rose-300">
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                  <div className="mt-3">
                    <FridayButton target={{ type: 'save', id: resource.id, title: resource.title }}/>
                  </div>
                  <Trail key={resource.id} seed={resource} library={library} busy={busy || refreshing}
                    change={trail => submit({trail})} open={onRelated} attach={onAttach}/>
                  {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
                  {resource.aiSummary.length > 0 && (
                    <ul className="mt-4 list-inside list-disc text-sm text-app-muted">
                      {resource.aiSummary.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  )}
                  {!resource.note && (
                    <button
                      disabled={refreshing}
                      onClick={() => {
                        setFocusNote(true);
                        setMode('edit');
                      }}
                      className="mt-5 flex w-full items-center gap-3 rounded-xl border border-dashed border-brand-caramel-400/50 bg-brand-caramel-400/5 p-4 text-xs font-semibold text-app-muted transition hover:bg-brand-caramel-400/15">
                      <StickyNote size={16} /> Add a note
                    </button>
                  )}
                  {resource.note && (
                    <div className="mt-5 rounded-xl border border-brand-caramel-400/30 bg-brand-caramel-400/10 p-3.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-caramel-700 dark:text-brand-cream-300">
                        <StickyNote className="h-3 w-3" /> Your note
                      </div>
                      <p className="mt-1.5 text-[12px] font-semibold text-app-text">
                        {resource.note.title}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-app-muted">
                        {resource.note.body}
                      </p>
                      <p className="mt-2 text-[9px] text-app-subtle">
                        Updated {timeAgo(resource.note.updatedAt)}
                      </p>
                    </div>
                  )}

                  {resource.tags.length > 0 && (
                    <div className="mt-5">
                      <h3 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-app-subtle">
                        Tags
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {resource.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-app-accent/10 px-2.5 py-1 text-[10px] font-medium text-app-accent">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-5 rounded-xl border border-app-border/10 bg-app-hover/5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-app-subtle">
                        Source
                      </p>
                      {onRefreshMetadata && (
                        <button
                          type="button"
                          onClick={() => void refreshMetadata()}
                          disabled={refreshing}
                          className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-semibold text-app-accent transition-colors hover:bg-app-accent/10 disabled:opacity-60">
                          {refreshing ? (
                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-2.5 w-2.5" />
                          )}
                          {refreshing ? 'Refreshing…' : 'Refresh metadata'}
                        </button>
                      )}
                    </div>
                    {resource.siteName && (
                      <p className="mt-1 text-[11px] font-semibold text-app-text">{resource.siteName}</p>
                    )}
                    <a
                      href={resource.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 flex items-center gap-1.5 break-all font-mono text-[10px] text-app-muted transition-colors hover:text-app-accent">
                      {resource.url}
                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                    </a>
                    {refreshError && <p className="mt-1.5 text-[10px] text-rose-500">{refreshError}</p>}
                  </div>

                  <p className="mt-5 text-center text-[9px] text-app-subtle">
                    Archived{' '}
                    {new Date(resource.createdAt).toLocaleDateString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                </>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
