import { SymbolIcon } from '../../desktop/SymbolIcon';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Clipboard, FolderPlus, Link2, Loader2, X } from 'lucide-react';
import { isAxiosError } from 'axios';
import {
  categories,
  guessKind,
  kindMeta,
  resourceTimeLabel,
  titleFromUrl,
  type ResourceKind,
  type WorkspaceFolder,
  type WorkspaceTag,
} from '../../data/workspace';
import { apiErrorMessage } from '../../lib/api';
import { previewResource, type ResourcePreview } from '../../lib/resources';
import { suggestTags } from '../../lib/tagSuggestions';
import { AppIcon, FolderGlyph } from '../../desktop/AppIcon';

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
  onExisting: (id: string) => void;
  open: boolean;
  folders: WorkspaceFolder[];
  availableTags: WorkspaceTag[];
  defaultFolderId: string | null;
  onClose: () => void;
  onCreateFolder: (name: string) => Promise<WorkspaceFolder>;
  onSave: (draft: SaveDraft) => Promise<void>;
}

type Phase = 'idle' | 'saving' | 'saved';
type PreviewResult = { url: string; metadata: ResourcePreview | null };

const fieldClass = 'w-full rounded-xl border border-app-control bg-app-card px-3 py-2.5 text-sm text-app-text outline-none placeholder:text-app-subtle focus:border-app-accent/60 focus:ring-2 focus:ring-app-accent/15';
const quietButton = 'arcivo-secondary inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-app-control px-3 py-2 text-xs font-semibold text-app-text hover:bg-app-hover/10';
const labelClass = 'mb-1.5 block text-xs font-semibold text-app-text';

function parsePageUrl(value: string): URL | null {
  const input = value.trim();
  if (!input || input.length > 2048 || /\s/.test(input)) return null;
  try {
    const parsed = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : `https://${input}`);
    if (!/^https?:$/.test(parsed.protocol) || !parsed.hostname.includes('.') || parsed.username || parsed.password) return null;
    return parsed.href.length <= 2048 ? parsed : null;
  } catch {
    return null;
  }
}

function getTags(value: string): string[] {
  return [...new Set(value.split(',').map(tag => tag.trim().toLowerCase()).filter(Boolean))];
}

export function SaveModal({
  seasonUrl = '', initialTitle = '', onExisting, open, folders, availableTags, defaultFolderId,
  onClose, onCreateFolder, onSave,
}: SaveModalProps) {
  const [url, setUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customKind, setCustomKind] = useState<ResourceKind | ''>('');
  const [chosenFolder, setChosenFolder] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderError, setFolderError] = useState('');
  const [urlError, setUrlError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [conflict, setConflict] = useState<{ url: string; existing: NonNullable<ResourcePreview['duplicate']> } | null>(null);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const folderSelectRef = useRef<HTMLSelectElement>(null);
  const pasteRequest = useRef(0);
  const reducedMotion = useReducedMotion();

  const parsed = parsePageUrl(url);
  const normalized = parsed?.href ?? '';
  const matchingPreview = preview?.url === normalized ? preview : null;
  const metadata = matchingPreview?.metadata;
  const duplicate = conflict?.url === normalized ? conflict.existing : metadata?.duplicate;
  const detectedKind = metadata?.kind ?? (normalized ? guessKind(normalized) : null);
  const previewKind = customKind || detectedKind;
  const kind = previewKind ? kindMeta[previewKind] : null;
  const PreviewIcon = kind?.icon ?? Link2;
  const previewTitle = customTitle.trim() || metadata?.title || (normalized ? titleFromUrl(normalized) : '');
  const previewHost = metadata?.siteName || parsed?.hostname.replace(/^www\./, '');
  const tagMetadata = metadata?.source !== 'fallback' ? metadata : null;
  const previewTime = metadata && previewKind && resourceTimeLabel(previewKind, metadata.readingMinutes, metadata.durationMinutes);
  const artwork = metadata?.thumbnailUrl;
  const folderSelection = chosenFolder ?? defaultFolderId ?? folders[0]?.id ?? '';
  const folder = folders.find(item => item.id === folderSelection);
  const tags = getTags(tagInput);
  const tagFragment = tagInput.split(',').at(-1)?.trim().toLowerCase() ?? '';
  const selectedTags = tagFragment ? getTags(tagInput.slice(0, tagInput.lastIndexOf(',') + 1)) : tags;
  const suggestions = open ? suggestTags({
    url: parsed,
    title: customTitle.trim() || tagMetadata?.title || '',
    description: tagMetadata?.description,
    siteName: tagMetadata?.siteName,
    kind: previewKind,
    library: availableTags,
    selected: selectedTags,
    fragment: tagFragment,
  }) : [];
  const busy = phase !== 'idle' || creatingFolder;
  const canClose = phase === 'idle' && !creatingFolder;

  useEffect(() => {
    if (!open) return;
    setUrl(seasonUrl);
    setCustomTitle(initialTitle);
    setCustomKind(seasonUrl ? 'series' : '');
    setChosenFolder(null);
    setTagInput('');
    setNote('');
    setNewFolder(null);
    setFolderError('');
    setUrlError('');
    setSaveError('');
    setPhase('idle');
    setPreview(null);
    setConflict(null);
    setFailedImage(null);
  }, [open, defaultFolderId, initialTitle, seasonUrl]);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const focusFrame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      pasteRequest.current += 1;
      cancelAnimationFrame(focusFrame);
      const focused = document.activeElement;
      if (opener instanceof HTMLElement && (focused === document.body || dialogRef.current?.contains(focused))) opener.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open || !normalized || phase !== 'idle') return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const metadata = await previewResource(normalized, controller.signal);
        if (!controller.signal.aborted) setPreview({ url: normalized, metadata });
      } catch {
        if (!controller.signal.aborted) setPreview({ url: normalized, metadata: null });
      }
    }, 320);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, normalized, phase]);

  useEffect(() => {
    if (!open || phase !== 'saved') return;
    const timer = window.setTimeout(onClose, 500);
    return () => window.clearTimeout(timer);
  }, [open, phase, onClose]);

  const updateUrl = (value: string) => {
    pasteRequest.current += 1;
    setUrl(value);
    setUrlError('');
    setSaveError('');
    setFailedImage(null);
  };

  const pasteLink = async () => {
    const request = ++pasteRequest.current;
    try {
      const value = (await navigator.clipboard.readText()).trim();
      if (request !== pasteRequest.current) return;
      if (!value) setUrlError('Your clipboard is empty. Copy a link first.');
      else updateUrl(value);
    } catch {
      if (request === pasteRequest.current) setUrlError('Paste the link directly into the URL field.');
    }
    inputRef.current?.focus();
  };

  const closeFolderForm = () => {
    setNewFolder(null);
    setFolderError('');
    folderSelectRef.current?.focus();
  };

  const addSuggestedTags = (names: string[]) => {
    setTagInput(`${[...selectedTags, ...names].join(', ')}, `);
    setSaveError('');
  };

  const createFolder = async () => {
    const name = newFolder?.trim();
    if (!name || busy) return;
    setCreatingFolder(true);
    setFolderError('');
    try {
      const created = await onCreateFolder(name);
      setChosenFolder(created.id);
      setNewFolder(null);
      requestAnimationFrame(() => folderSelectRef.current?.focus());
    } catch (error) {
      setFolderError(apiErrorMessage(error));
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || duplicate || newFolder !== null) return;
    if (!normalized) {
      setUrlError(url.trim() ? 'Enter a valid web link, such as https://example.com.' : 'Enter a link to save.');
      inputRef.current?.focus();
      return;
    }
    if (tags.length > 10 || tags.some(tag => tag.length > 30)) {
      setSaveError('Use up to 10 tags with 30 characters or fewer per tag.');
      document.getElementById('save-tags')?.focus();
      return;
    }

    pasteRequest.current += 1;
    setSaveError('');
    setPhase('saving');
    try {
      await onSave({
        url: normalized,
        title: customTitle.trim() || undefined,
        kind: customKind || undefined,
        folderId: folder?.id ?? '',
        tags,
        note: note.trim(),
      });
      setPhase('saved');
    } catch (error) {
      const existing = isAxiosError<{ existing?: NonNullable<ResourcePreview['duplicate']> }>(error)
        && error.response?.status === 409 ? error.response.data.existing : undefined;
      if (existing) setConflict({ url: normalized, existing });
      else setSaveError(apiErrorMessage(error));
      setPhase('idle');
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
          transition={{ duration: reducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-[115] flex items-end justify-center sm:items-center sm:p-4">
          <div aria-hidden="true" onClick={() => canClose && onClose()} className="absolute inset-0 bg-slate-950/55" />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-modal-title"
            initial={{ y: reducedMotion ? 0 : 14 }}
            animate={{ y: 0 }}
            exit={{ y: reducedMotion ? 0 : 8 }}
            transition={{ duration: reducedMotion ? 0 : 0.18 }}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.stopPropagation();
                if (!canClose) return;
                if (newFolder !== null) closeFolderForm();
                else onClose();
              }
              if (event.key === 'Tab') {
                const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:enabled, input:enabled, select:enabled, textarea:enabled'));
                const first = controls[0];
                const last = controls.at(-1);
                if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
                  event.preventDefault();
                  (event.shiftKey ? last : first)?.focus();
                }
              }
            }}
            className="relative flex max-h-[92dvh] w-full max-w-2xl select-text flex-col overflow-hidden rounded-t-2xl border border-app-border/15 bg-app-panel shadow-2xl sm:rounded-2xl">
            <header className="flex items-center gap-3 border-b border-app-border/10 px-4 py-3.5 sm:px-6">
              <AppIcon name="new-save" size={36} />
              <h2 id="save-modal-title" className="flex-1 text-base font-semibold tracking-tight text-app-text">Save to Arcivo</h2>
              <button type="button" aria-label="Close" disabled={!canClose} onClick={onClose} className={quietButton}><X size={16} /></button>
            </header>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <fieldset disabled={busy} className="min-w-0 space-y-4 px-4 py-4 sm:px-6">
                  <div>
                    <label htmlFor="save-url" className={labelClass}>Page URL</label>
                    <div className="flex items-stretch gap-2">
                      <input
                        id="save-url" ref={inputRef} value={url}
                        type="text" inputMode="url" autoCapitalize="none" autoComplete="off" spellCheck={false}
                        placeholder="https://example.com/article"
                        aria-invalid={Boolean(urlError)} aria-describedby={urlError ? 'save-url-error' : undefined}
                        onChange={event => updateUrl(event.target.value)} className={fieldClass}
                      />
                      <button type="button" onClick={() => void pasteLink()} className={quietButton}><Clipboard size={14} /> Paste</button>
                    </div>
                    {urlError && <p id="save-url-error" role="alert" className="mt-1.5 text-xs text-app-danger">{urlError}</p>}
                  </div>

                  {parsed && kind && (
                    <div className="overflow-hidden rounded-xl border border-app-border/10 bg-app-card">
                      <div className="flex items-center gap-3 p-3">
                        {artwork && artwork !== failedImage ? (
                          <img src={artwork} alt="" referrerPolicy="no-referrer" onError={() => setFailedImage(artwork)} className="h-16 w-20 shrink-0 rounded-lg bg-app-hover/10 object-cover sm:w-24" />
                        ) : (
                          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-gradient-to-tr text-white ${kind.gradient}`}><PreviewIcon size={20} /></span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-app-text">{previewTitle}</p>
                          <p className="truncate text-xs text-app-muted">{[previewHost, metadata?.author].filter(Boolean).join(' · ')}</p>
                          {metadata?.description && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-app-muted">{metadata.description}</p>}
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-app-muted">
                            <span className="inline-flex items-center gap-1 rounded-md bg-app-accent/10 px-1.5 py-0.5 font-semibold text-app-accent"><SymbolIcon icon={kind.icon} gradient={kind.gradient} size={15} />{kind.label}</span>
                            {previewTime && previewTime !== kind.label && <span>{previewTime}</span>}
                            <span role="status" className="inline-flex items-center gap-1">
                              {!matchingPreview && phase === 'idle' && <><Loader2 size={12} className="motion-safe:animate-spin" /> Loading preview</>}
                              {matchingPreview && (!metadata || metadata.source === 'fallback') && 'Limited preview'}
                              {metadata && metadata.source !== 'fallback' && (!artwork || artwork === failedImage) && 'Preview image unavailable'}
                            </span>
                          </div>
                        </div>
                      </div>
                      {duplicate && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-app-border/10 bg-app-accent/5 px-3 py-2.5 text-xs">
                          <p role="status" className="text-app-text">Already saved in {duplicate.folder || 'your archive'}</p>
                          <button type="button" className="font-semibold text-app-accent hover:underline" onClick={() => { onClose(); onExisting(duplicate.id); }}>Open existing save</button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="save-category" className={labelClass}>Category</label>
                      <select id="save-category" value={customKind} onChange={event => setCustomKind(event.target.value as ResourceKind | '')} className={fieldClass}>
                        <option value="">Auto{detectedKind ? ` · ${categories[detectedKind]}` : ''}</option>
                        {Object.entries(categories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="save-title" className={labelClass}>Title</label>
                      <input id="save-title" value={customTitle} onChange={event => setCustomTitle(event.target.value)} maxLength={300} placeholder={metadata?.title || 'Use page title'} className={fieldClass} />
                    </div>
                  </div>
                  {previewKind && ['movie', 'series', 'episode', 'streaming'].includes(previewKind) && <p className="flex items-center gap-1.5 text-xs text-app-muted"><AppIcon name="watchlist" size={17} />This save will also appear in Watchlist.</p>}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="save-folder" className={labelClass}>Save to</label>
                      <div className="flex items-stretch gap-2">
                        {folder && <FolderGlyph folderId={folder.id} color={folder.color} size={20} className="self-center" />}
                        <select ref={folderSelectRef} id="save-folder" value={folder?.id ?? ''} onChange={event => setChosenFolder(event.target.value)} className={fieldClass}>
                          <option value="">No folder</option>
                          {folders.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                        <button type="button" onClick={() => newFolder === null ? setNewFolder('') : closeFolderForm()} aria-expanded={newFolder !== null} aria-controls="save-new-folder" className={quietButton}><FolderPlus size={15} /> New folder</button>
                      </div>
                      {newFolder !== null && (
                        <div id="save-new-folder" className="mt-2 rounded-xl border border-app-border/10 bg-app-hover/5 p-2">
                          <div className="flex gap-2">
                            <input
                              autoFocus aria-label="Folder name" placeholder="Folder name" maxLength={60} value={newFolder}
                              onChange={event => { setNewFolder(event.target.value); setFolderError(''); }}
                              onKeyDown={event => {
                                if (event.key !== 'Enter') return;
                                event.preventDefault();
                                void createFolder();
                              }}
                              className={fieldClass}
                            />
                            <button type="button" onClick={() => void createFolder()} disabled={!newFolder.trim()} className={quietButton}>{creatingFolder ? 'Creating…' : 'Create'}</button>
                          </div>
                          {folderError && <p role="alert" className="mt-1.5 text-xs text-app-danger">{folderError}</p>}
                        </div>
                      )}
                    </div>
                    <div>
                      <label htmlFor="save-tags" className={labelClass}>Tags</label>
                      <input id="save-tags" value={tagInput} onChange={event => { setTagInput(event.target.value); setSaveError(''); }} placeholder="research, design" className={fieldClass} />
                      {suggestions.length > 0 && (
                        <div className="mt-2 space-y-1.5" role="group" aria-label="Suggested tags">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-app-muted">{tagFragment ? 'Matching tags' : 'Suggested tags'}</span>
                            {parsed && !tagFragment && suggestions.length > 1 && (
                              <button type="button" onClick={() => addSuggestedTags(suggestions)} className="text-[11px] font-semibold text-app-accent hover:underline">Add all</button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {suggestions.map(tag => (
                              <button key={tag} type="button" onClick={() => addSuggestedTags([tag])} className="rounded-md bg-app-accent/10 px-2 py-1 text-xs font-medium text-app-accent hover:bg-app-accent/20">+ {tag}</button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="save-note" className={labelClass}>Note</label>
                    <textarea id="save-note" rows={2} maxLength={2000} value={note} onChange={event => setNote(event.target.value)} placeholder="Why are you saving this?" className={`${fieldClass} resize-y`} />
                  </div>
                </fieldset>
              </div>

              <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-app-border/10 px-4 py-3 sm:px-6">
                {saveError && <p role="alert" className="basis-full text-xs text-app-danger">{saveError}</p>}
                <button type="button" disabled={!canClose} onClick={onClose} className={quietButton}>Cancel</button>
                <button type="submit" disabled={busy || Boolean(duplicate) || newFolder !== null} className="arcivo-primary inline-flex min-w-28 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold">
                  {phase === 'saving' && <><Loader2 size={14} className="motion-safe:animate-spin" /> Saving…</>}
                  {phase === 'saved' && <><Check size={14} /> Saved</>}
                  {phase === 'idle' && 'Save link'}
                </button>
              </footer>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
