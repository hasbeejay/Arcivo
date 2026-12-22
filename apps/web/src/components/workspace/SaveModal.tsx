import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Folder as FolderIcon,
  Globe,
  Link2,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  guessKind,
  hostnameFromInput,
  kindMeta,
  resourceTimeLabel,
  titleFromUrl,
  categories,
  type ResourceKind,
  type WorkspaceFolder,
} from '../../data/workspace';
import { apiErrorMessage } from '../../lib/api';
import { previewResource, type ResourcePreview } from '../../lib/resources';

export interface SaveDraft {
  title?: string;
  kind?: ResourceKind;
  url: string;
  folderId: string;
  tags: string[];
  note: string;
}

interface SaveModalProps {
  initialTitle?: string;
  seasonUrl?: string;
  onExisting?: (id: string) => void;
  open: boolean;
  folders: WorkspaceFolder[];
  defaultFolderId: string | null;
  onClose: () => void;
  onSave: (draft: SaveDraft) => Promise<void>;
}

type Phase = 'idle' | 'saving' | 'saved';

function normalizeUrl(value: string): string {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export function SaveModal({ seasonUrl = '', initialTitle = '', onExisting, open, folders, defaultFolderId, onClose, onSave }: SaveModalProps) {
  const [url, setUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customKind, setCustomKind] = useState<ResourceKind | ''>('');
  const [chosenFolder, setFolderId] = useState('');
  const folderId = folders.some(folder => folder.id === chosenFolder) ? chosenFolder : folders[0]?.id ?? '';
  const [tags, setTags] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [remotePreview, setRemotePreview] = useState<ResourcePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [previewImageFailed, setPreviewImageFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (!open) return;
    setUrl(seasonUrl);
    setCustomTitle(initialTitle);
    setCustomKind(seasonUrl ? 'series' : '');
    setTags('');
    setNote('');
    setError('');
    setPhase('idle');
    setRemotePreview(null);
    setPreviewLoading(false);
    setPreviewError('');
    setPreviewImageFailed(false);
    setFolderId(defaultFolderId ?? '');
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 220);
    return () => window.clearTimeout(focusTimer);
  }, [open, defaultFolderId, initialTitle, seasonUrl]);

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && phase === 'idle') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, phase, onClose]);

  const trimmedUrl = url.trim();
  const normalized = trimmedUrl ? normalizeUrl(trimmedUrl) : '';
  const host = trimmedUrl ? hostnameFromInput(trimmedUrl) : null;
  const detectedKind = remotePreview?.kind ?? (host ? guessKind(normalized) : null);
  const previewKind = customKind || detectedKind;
  const previewMeta = previewKind ? kindMeta[previewKind] : null;
  const PreviewIcon = previewMeta?.icon ?? Link2;
  const previewTitle = customTitle.trim() || remotePreview?.title || (host ? titleFromUrl(normalized) : '');
  const previewHost = remotePreview?.siteName || host;
  const previewDuration = remotePreview
    ? resourceTimeLabel(
        customKind || remotePreview.kind,
        remotePreview.readingMinutes,
        remotePreview.durationMinutes,
      )
    : null;

  useEffect(() => {
    if (!open || !host) {
      setRemotePreview(null);
      setPreviewLoading(false);
      setPreviewError('');
      return;
    }
    setRemotePreview(null);
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewError('');
      try {
        const metadata = await previewResource(normalized);
        if (!cancelled) {
          setRemotePreview(metadata);
          setPreviewImageFailed(false);
        }
      } catch (previewFailure) {
        if (!cancelled) {
          setRemotePreview(null);
          setPreviewError(apiErrorMessage(previewFailure));
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, host, normalized]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phase !== 'idle' || remotePreview?.duplicate) return;

    if (!trimmedUrl) {
      setError('Paste a link to archive.');
      return;
    }

    try {
      const parsed = new URL(normalized);
      if (!/^https?:$/.test(parsed.protocol)) throw new Error('invalid protocol');
      if (!parsed.hostname.includes('.')) throw new Error('invalid host');
    } catch {
      setError('That does not look like a valid URL. Try https://example.com/article.');
      return;
    }

    setError('');
    setPhase('saving');

    try {
      await onSave({
        url: normalized,
        kind: customKind || undefined,
        title: customTitle.trim() || undefined,
        folderId: folderId || folders[0]?.id || '',
        tags: tags
          .split(',')
          .map((tag) => tag.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 6),
        note: note.trim(),
      });

      setPhase('saved');
      const closeTimer = window.setTimeout(() => onClose(), 720);
      timers.current.push(closeTimer);
    } catch (saveError) {
      setPhase('idle');
      setError(apiErrorMessage(saveError));
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="save-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <div
            aria-hidden="true"
            onClick={() => phase === 'idle' && onClose()}
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm dark:bg-black/65"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-modal-title"
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-app-border/10 bg-app-panel/95 shadow-2xl backdrop-blur-2xl sm:rounded-3xl">
            <div className="relative shrink-0 border-b border-app-border/10 px-5 py-4 sm:px-6">
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-brand-berry-500/10 via-brand-cream-400/10 to-brand-sage-400/15" />
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-brand-berry-600 to-brand-coral-500 text-white shadow-lg shadow-brand-berry-600/25">
                    <Link2 className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 id="save-modal-title" className="text-[15px] font-bold tracking-tight text-app-text">
                      Archive something worth keeping
                    </h3>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-app-muted">
                      Save a streaming title, podcast, course or any link. You can adjust the title and category before saving.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => phase === 'idle' && onClose()}
                  aria-label="Close"
                  className="rounded-lg p-1.5 text-app-subtle transition-colors hover:bg-app-hover/10 hover:text-app-text">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
                <div>
                  <label
                    htmlFor="save-url"
                    className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-app-muted">
                    <Globe className="h-3 w-3" /> Page URL
                  </label>
                  <div className="relative">
                    <Link2 className="absolute left-3.5 top-3 h-4 w-4 text-app-subtle" />
                    <input
                      ref={inputRef}
                      id="save-url"
                      type="text"
                      value={url}
                      onChange={(event) => {
                        setUrl(event.target.value);
                        setCustomTitle(initialTitle);
                        setCustomKind('');
                        if (error) setError('');
                      }}
                      placeholder="https://example.com/article/building-better-apis"
                      className="w-full rounded-xl border border-app-border/10 bg-app-hover/5 py-2.5 pl-10 pr-10 text-[13px] text-app-text outline-none transition-all placeholder:text-app-subtle focus:border-app-accent/40 focus:bg-app-panel/60 focus:ring-4 focus:ring-app-accent/15"
                    />
                    {host && (
                      <span className="absolute right-3 top-3 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                  <AnimatePresence initial={false}>
                    {error && (
                      <motion.p
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden pt-1.5 text-[11px] font-medium text-rose-500">
                        {error}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>

                <AnimatePresence initial={false}>
                  {remotePreview?.duplicate && (
                    <div key="duplicate" role="status" className="rounded-xl bg-app-accent/10 p-3 text-xs text-app-text">
                      Already archived in {remotePreview.duplicate.folder} · {remotePreview.duplicate.title}
                      <button type="button" className="ml-2 font-bold text-app-accent" onClick={() => {
                        onClose();
                        onExisting?.(remotePreview.duplicate!.id);
                      }}>Open existing save</button>
                    </div>
                  )}
                  {host && previewMeta && (
                    <motion.div key="preview"
                      initial={{ opacity: 0, y: -6, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: 'auto' }}
                      exit={{ opacity: 0, y: -6, height: 0 }}
                      className="overflow-hidden">
                      <div className="overflow-hidden rounded-xl border border-app-border/10 bg-app-hover/5">
                        {remotePreview?.thumbnailUrl && !previewImageFailed && (
                          <div className="relative h-32 w-full overflow-hidden bg-app-hover/10">
                            <img
                              src={remotePreview.thumbnailUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={() => setPreviewImageFailed(true)}
                              className="h-full w-full object-contain"
                            />
                            <span className="absolute left-2.5 top-2.5 rounded-md border border-white/20 bg-black/45 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur-sm">
                              {previewMeta.label}
                            </span>
                          </div>
                        )}
                        <div className="flex items-start gap-3 p-2.5">
                          {!remotePreview?.thumbnailUrl || previewImageFailed ? (
                            <span
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr text-white ${previewMeta.gradient}`}>
                              {previewLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <PreviewIcon className="h-4 w-4" />
                              )}
                            </span>
                          ) : null}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-semibold text-app-text">{previewTitle}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-app-subtle">
                              {previewHost && (
                                <span className="flex items-center gap-1 font-mono">
                                  {remotePreview?.faviconUrl && (
                                    <img
                                      src={remotePreview.faviconUrl}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      onError={(event) => {
                                        event.currentTarget.style.display = 'none';
                                      }}
                                      className="h-3 w-3 rounded-sm"
                                    />
                                  )}
                                  {previewHost}
                                </span>
                              )}
                              {remotePreview?.author && (
                                <span className="truncate">· {remotePreview.author}</span>
                              )}
                            </div>
                            {remotePreview?.description && (
                              <p className="mt-1.5 line-clamp-2 text-[10.5px] leading-relaxed text-app-muted">
                                {remotePreview.description}
                              </p>
                            )}
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-app-accent/10 px-1.5 py-0.5 text-[9px] font-medium text-app-accent">
                                {previewMeta.label}
                              </span>
                              {remotePreview && previewDuration && (
                                <span className="rounded-full bg-app-hover/10 px-1.5 py-0.5 text-[9px] font-medium text-app-muted">
                                  {previewDuration}
                                </span>
                              )}
                              {previewLoading && (
                                <span className="flex items-center gap-1 text-[9px] text-app-subtle">
                                  <Loader2 className="h-2.5 w-2.5 animate-spin" /> Fetching metadata…
                                </span>
                              )}
                              {remotePreview && !previewLoading && (
                                <span className="flex items-center gap-1 text-[9px] text-emerald-600 dark:text-emerald-400">
                                  <Check className="h-2.5 w-2.5" /> {remotePreview.thumbnailUrl && !previewImageFailed ? 'Image preview' : remotePreview.source === 'fallback' ? 'Link only' : 'Text preview'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      {previewError && (
                        <p className="mt-1.5 text-[10px] leading-relaxed text-amber-600 dark:text-amber-400">
                          {previewError} You can still archive the link — metadata will be added when available.
                        </p>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-app-muted">Category
                    <select aria-label="Category" value={customKind}
                      onChange={e => setCustomKind(e.target.value as ResourceKind | '')}
                      className="mt-1 block w-full rounded-xl border border-app-border/10 bg-app-card p-2.5 text-app-text">
                      <option value="">Auto{detectedKind ? ' · ' + categories[detectedKind] : ''}</option>
                      {Object.entries(categories).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-app-muted">Title (optional)
                    <input value={customTitle} onChange={e => setCustomTitle(e.target.value)} maxLength={300}
                      placeholder={remotePreview?.title || 'Use page title'}
                      className="mt-1 block w-full rounded-xl border border-app-border/10 bg-app-card p-2.5 text-app-text"/>
                  </label>
                </div>
                {previewKind && ['movie','series','episode','streaming'].includes(previewKind) && (
                  <p className="text-xs text-app-muted">Added to Watchlist when saved. Choose Movie or TV series if the page hides its type.</p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="save-folder"
                      className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-app-muted">
                      <FolderIcon className="h-3 w-3" /> Folder
                    </label>
                    <select
                      id="save-folder"
                      value={folderId}
                      onChange={(event) => setFolderId(event.target.value)}
                      className="w-full rounded-xl border border-app-border/10 bg-app-hover/5 px-3 py-2.5 text-[12.5px] text-app-text outline-none transition-all focus:border-app-accent/40 focus:ring-4 focus:ring-app-accent/15">
                      {folders.map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {folder.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="save-tags"
                      className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-app-muted">
                      <Sparkles className="h-3 w-3" /> Tags
                    </label>
                    <input
                      id="save-tags"
                      type="text"
                      value={tags}
                      onChange={(event) => setTags(event.target.value)}
                      placeholder="api, design"
                      className="w-full rounded-xl border border-app-border/10 bg-app-hover/5 px-3 py-2.5 text-[12.5px] text-app-text outline-none transition-all placeholder:text-app-subtle focus:border-app-accent/40 focus:ring-4 focus:ring-app-accent/15"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="save-note"
                    className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-app-muted">
                    Note <span className="normal-case tracking-normal text-app-subtle">(optional)</span>
                  </label>
                  <textarea
                    id="save-note"
                    rows={2}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="What do you want to do with this later?"
                    className="w-full resize-none rounded-xl border border-app-border/10 bg-app-hover/5 px-3 py-2.5 text-[12.5px] text-app-text outline-none transition-all placeholder:text-app-subtle focus:border-app-accent/40 focus:ring-4 focus:ring-app-accent/15"
                  />
                  {note.trim() && (
                    <p className="mt-1 text-[11px] text-app-muted">
                      The first line becomes the title in Notes. You can rename it there.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-3 border-t border-app-border/10 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <span className="flex items-center gap-1.5 text-[10px] text-app-subtle">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  Link + fetched metadata stored
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => phase === 'idle' && onClose()}
                    className="flex-1 rounded-xl px-4 py-2 text-[12px] font-semibold text-app-muted transition-colors hover:bg-app-hover/10 hover:text-app-text sm:flex-none">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={phase !== 'idle' || !!remotePreview?.duplicate}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-berry-600 via-brand-berry-500 to-brand-coral-500 px-4 py-2 text-[12px] font-semibold text-white shadow-lg shadow-brand-berry-600/25 transition-all hover:shadow-brand-berry-600/40 disabled:cursor-not-allowed disabled:opacity-90 sm:flex-none">
                    {phase === 'saving' && (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Archiving…
                      </>
                    )}
                    {phase === 'saved' && (
                      <>
                        <Check className="h-3.5 w-3.5" /> Saved
                      </>
                    )}
                    {phase === 'idle' && (
                      <>
                        <Link2 className="h-3.5 w-3.5" /> Archive link
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
