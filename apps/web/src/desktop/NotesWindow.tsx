import { ItemMenuButton } from './ItemMenu';
import { FridayButton } from './Friday';
import { useEffect, useRef, useState } from 'react';
import {
  Bold,
  BookOpen,
  Check,
  ChevronDown,
  Code,
  Download,
  Heading2,
  Italic,
  Link2,
  List,
  ListChecks,
  Loader2,
  PanelLeft,
  Pin,
  Plus,
  Quote,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { timeAgo, type WorkspaceResource } from '../data/workspace';
import { AppIcon } from './AppIcon';
import { NotePreview } from './NotePreview';
import type { useNotebook } from './useNotebook';
import './notes.css';

interface NotesWindowProps {
  notebook: ReturnType<typeof useNotebook>;
  resources: WorkspaceResource[];
  userId: string;
  compact: boolean;
  onOpenResource: (id: string) => void;
}

const templates = [
  {
    title: 'Reading notes',
    contentMarkdown: '## Main idea\n\n\n## Favorite passage\n\n> \n\n## Questions\n\n- ',
  },
  {
    title: 'Study session',
    contentMarkdown:
      '## Today’s goal\n\n\n## Key concepts\n\n- \n\n## Review\n\n- [ ] Explain it in my own words\n- [ ] Try a practice question',
  },
  { title: 'Checklist', contentMarkdown: '- [ ] First task\n- [ ] Second task' },
];
const tools = [
  { label: 'Heading', icon: Heading2, mark: '## ' },
  { label: 'Bold', icon: Bold, mark: '**', key: 'b' },
  { label: 'Italic', icon: Italic, mark: '*', key: 'i' },
  { label: 'Inline code', icon: Code, mark: '`' },
  { label: 'Quote', icon: Quote, mark: '> ' },
  { label: 'Bullet list', icon: List, mark: '- ' },
  { label: 'Checklist', icon: ListChecks, mark: '- [ ] ' },
];

function readPins(key: string): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function NotesWindow({
  notebook,
  resources,
  userId,
  compact,
  onOpenResource,
}: NotesWindowProps) {
  const { notes, selected, loading, busy, status, error, edit, flush, navigate, load } = notebook;
  const pinKey = 'arcivo.notes.pinned.' + userId;
  const [pins, setPins] = useState(() => readPins(pinKey));
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(false);
  const [menu, setMenu] = useState<'templates' | 'link' | 'delete' | null>(null);
  const [narrow, setNarrow] = useState(compact);
  const [sidebar, setSidebar] = useState(!compact);
  const container = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const titleFocus = useRef(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) setNarrow(entry.contentRect.width < 610);
    });
    observer.observe(container.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => setSidebar(!narrow), [narrow]);
  useEffect(() => {
    setMenu(null);
    if (titleFocus.current && titleRef.current) {
      titleRef.current.select();
      titleFocus.current = false;
    }
  }, [selected?.id]);

  const body = selected?.contentMarkdown ?? '';
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const pinned = !!selected && pins.includes(selected.id);
  const search = query.trim().toLowerCase();
  const visible = notes
    .filter((note) => {
      if (filter === 'Pinned' && !pins.includes(note.id)) return false;
      if (filter === 'Linked' && !note.resourceId) return false;
      return [note.title, note.contentMarkdown, note.resource?.title].some((t) =>
        t?.toLowerCase().includes(search),
      );
    })
    .sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)));

  function remember(next: string[]) {
    setPins(next);
    try {
      localStorage.setItem(pinKey, JSON.stringify(next));
    } catch {
      /* Private browsing can disable storage. */
    }
  }
  async function create(template?: (typeof templates)[number]) {
    titleFocus.current = true;
    if (await navigate('create', '', template)) {
      setFilter('All');
      setQuery('');
      setPreview(false);
      setMenu(null);
      if (narrow) setSidebar(false);
    } else titleFocus.current = false;
  }
  function format(mark: string) {
    const input = bodyRef.current;
    if (!input || busy) return;
    const end = input.selectionEnd;
    const block = mark.endsWith(' ');
    const start = block
      ? body.slice(0, input.selectionStart).lastIndexOf('\n') + 1
      : input.selectionStart;
    const selection = body.slice(start, end);
    const insertion = block
      ? selection
          .split('\n')
          .map((line) => mark + line)
          .join('\n')
      : mark + selection + mark;
    const next = body.slice(0, start) + insertion + body.slice(end);
    if (next.length > 20000) return;
    edit({ contentMarkdown: next });
    requestAnimationFrame(() => {
      if (input !== bodyRef.current) return;
      input.focus();
      input.setSelectionRange(
        block ? start + insertion.length : start + mark.length,
        start + insertion.length - (block ? 0 : mark.length),
      );
    });
  }
  function download() {
    if (!selected) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(['# ' + selected.title + '\n\n' + body], { type: 'text/markdown;charset=utf-8' }),
    );
    link.download = (selected.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Note') + '.md';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <div
      ref={container}
      className="notebook relative flex min-h-0 min-w-0 flex-1 text-app-text"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setMenu(null);
          if (narrow) setSidebar(false);
        }
        if (!(event.metaKey || event.ctrlKey)) return;
        const key = event.key.toLowerCase();
        if (key === 's') {
          event.preventDefault();
          void flush();
        }
        const tool = tools.find((tool) => tool.key === key);
        if (tool && event.target === bodyRef.current) {
          event.preventDefault();
          format(tool.mark);
        }
      }}>
      {sidebar && narrow && (
        <button
          aria-label="Close note list"
          className="absolute inset-0 z-10 bg-black/25"
          onClick={() => setSidebar(false)}
        />
      )}
      {sidebar && (
        <aside
          className={`note-list flex h-full w-[228px] max-w-full shrink-0 flex-col border-r border-app-border/10 p-3 ${narrow ? 'absolute inset-y-0 left-0 z-20 shadow-xl' : ''}`}>
          <div className="mb-3 flex items-center gap-2">
            <AppIcon name="notes" size={26} />
            <h2 className="text-base font-bold tracking-tight">Notes</h2>
            <span className="text-xs text-app-subtle">{notes.length}</span>
            {narrow && (
              <button
                className="note-tool ml-auto"
                aria-label="Hide notes"
                onClick={() => setSidebar(false)}>
                <X />
              </button>
            )}
          </div>
          <label className="flex items-center gap-2 rounded-lg border border-app-border/10 bg-app-card/80 px-2 py-2 focus-within:border-app-accent">
            <Search size={14} className="shrink-0 text-app-subtle" />
            <input
              aria-label="Search notes"
              type="search"
              placeholder="Search notes and links"
              className="min-w-0 flex-1 bg-transparent text-xs outline-none"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="my-3 flex rounded-lg bg-app-hover/5 p-0.5">
            {['All', 'Pinned', 'Linked'].map((label) => (
              <button
                key={label}
                aria-pressed={filter === label}
                className={`flex-1 rounded-md py-1 text-[11px] font-medium transition ${filter === label ? 'bg-app-card shadow-sm' : 'text-app-muted hover:bg-app-hover/5'}`}
                onClick={() => setFilter(label)}>
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-auto">
            {visible.map((note) => (
              <div key={note.id} data-arcivo-note={note.id} className="relative">
              <button
                disabled={busy}
                aria-current={selected?.id === note.id}
                className="note-row !pr-10"
                onClick={async () => {
                  if (await navigate('select', note.id)) {
                    if (narrow) setSidebar(false);
                    setMenu(null);
                  }
                }}>
                <span className="flex items-center gap-1.5">
                  {pins.includes(note.id) && (
                    <Pin size={12} className="shrink-0 fill-current text-amber-600" />
                  )}
                  <strong className="truncate text-[13px] font-semibold">
                    {note.title || 'Untitled note'}
                  </strong>
                </span>
                <span className="mt-1 block truncate text-xs text-app-muted">
                  {note.contentMarkdown.replace(/[#*>`]/g, '').trim() || 'Empty note'}
                </span>
                <span className="mt-2 flex items-center gap-1.5 text-[10px] text-app-subtle">
                  {timeAgo(note.updatedAt)}
                  {note.resource && (
                    <>
                      <Link2 size={11} className="shrink-0" />
                      <span className="truncate">{note.resource.title}</span>
                    </>
                  )}
                </span>
              </button>
              <div className="absolute right-1.5 top-1.5">
                <ItemMenuButton title={note.title || 'Untitled note'} />
              </div>
              </div>
            ))}
            {!loading && !visible.length && (
              <p className="p-2 text-xs text-app-muted">
                {search
                  ? 'No matching notes'
                  : filter === 'All'
                    ? 'No notes yet'
                    : `No ${filter.toLowerCase()} notes yet`}
              </p>
            )}
          </div>
        </aside>
      )}
      <section className="relative flex min-w-0 flex-1 flex-col bg-app-panel">
        <div className="flex items-center gap-1 border-b border-app-border/10 px-2 py-2">
          <button
            className="note-tool"
            title="Toggle note list"
            aria-label="Toggle note list"
            aria-expanded={sidebar}
            onClick={() => setSidebar(!sidebar)}>
            <PanelLeft />
          </button>
          <div className="flex rounded-lg bg-app-hover/5 p-0.5">
            <button
              disabled={busy || loading}
              className="note-tool"
              title="New note"
              aria-label="New note"
              onClick={() => void create()}>
              <Plus />
            </button>
            <button
              disabled={busy || loading}
              className="note-tool"
              aria-label="Note templates"
              title="Note templates"
              aria-expanded={menu === 'templates'}
              onClick={() => setMenu(menu === 'templates' ? null : 'templates')}>
              <ChevronDown />
            </button>
          </div>
          {selected && (
            <>
              <div className="ml-auto flex items-center gap-0.5">
                <button
                  className="note-tool"
                  aria-label={pinned ? 'Unpin note' : 'Pin note'}
                  title={pinned ? 'Unpin note' : 'Pin on this device'}
                  aria-pressed={pinned}
                  onClick={() =>
                    remember(pinned ? pins.filter((id) => id !== selected.id) : [...pins, selected.id])
                  }>
                  <Pin fill={pinned ? 'currentColor' : 'none'} />
                </button>
                <button
                  className="note-tool"
                  title="Link to a save"
                  aria-label="Link to a save"
                  aria-expanded={menu === 'link'}
                  onClick={() => setMenu(menu === 'link' ? null : 'link')}>
                  <Link2 />
                </button>
                <button
                  className="note-tool"
                  title="Export Markdown"
                  aria-label="Export Markdown"
                  onClick={download}>
                  <Download />
                </button>
                <button
                  className="note-tool"
                  title="Delete note"
                  aria-label="Delete note"
                  onClick={() => setMenu(menu === 'delete' ? null : 'delete')}>
                  <Trash2 />
                </button>
              </div>
            </>
          )}
        </div>
        {menu === 'templates' && (
          <div className="note-strip">
            {templates.map((t) => (
              <button
                key={t.title}
                className="note-option"
                disabled={busy}
                onClick={() => void create(t)}>
                {t.title}
              </button>
            ))}
          </div>
        )}
        {menu === 'link' && selected && (
          <div className="note-strip">
            <select
              disabled={busy}
              className="min-w-0 flex-1 rounded-lg border border-app-border/15 bg-app-card px-2 py-2 text-xs"
              aria-label="Linked resource"
              value={selected.resourceId ?? ''}
              onChange={(event) => {
                const resource = resources.find((r) => r.id === event.target.value) ?? null;
                edit({ resourceId: resource?.id ?? null, resource });
                setMenu(null);
                void flush();
              }}>
              <option value="">No linked resource</option>
              {selected.resource && !resources.some((r) => r.id === selected.resourceId) && (
                <option value={selected.resource.id}>{selected.resource.title}</option>
              )}
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
        )}
        {menu === 'delete' && selected && (
          <div className="note-strip text-xs">
            <span className="mr-auto">Delete this note?</span>
            <button className="note-option" onClick={() => setMenu(null)}>
              Cancel
            </button>
            <button
              className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white"
              disabled={busy}
              onClick={async () => {
                if (await navigate('delete')) {
                  remember(pins.filter((id) => id !== selected.id));
                  setMenu(null);
                }
              }}>
              Delete
            </button>
          </div>
        )}
        {error && (
          <div role="alert" className="note-strip text-xs text-rose-600 dark:text-rose-300">
            {error}
            <button
              className="note-option"
              onClick={() => (status === 'Retry save' ? void flush() : void load())}>
              Retry
            </button>
          </div>
        )}
        {loading ? (
          <Loader2 className="m-auto animate-spin" />
        ) : !selected ? (
          <div className="m-auto flex flex-col items-center gap-3 px-4 text-center">
            <AppIcon name="notes" size={64} className="-rotate-6 drop-shadow-lg" />
            <h3 className="text-xl font-bold tracking-tight">Start your notebook</h3>
            <p className="max-w-xs text-sm text-app-muted">
              Capture an idea or keep a reading list alongside your saved links.
            </p>
            <button
              className="rounded-xl bg-brand-berry-600 px-4 py-2 text-sm font-semibold text-white"
              disabled={busy}
              onClick={() => void create()}>
              Write a note
            </button>
            <div className="flex flex-wrap justify-center gap-1">
              {templates.map((t) => (
                <button
                  className="note-option"
                  disabled={busy}
                  key={t.title}
                  onClick={() => void create(t)}>
                  {t.title}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="px-5 pb-3 pt-4">
              <input
                key={selected.id}
                ref={titleRef}
                readOnly={busy}
                maxLength={160}
                value={selected.title}
                onChange={(e) => edit({ title: e.target.value })}
                placeholder="Untitled note"
                aria-label="Note title"
                className="w-full bg-transparent text-[22px] font-bold leading-tight tracking-tight outline-none"
              />
              <div className="mt-2 flex items-center gap-2 text-[11px] text-app-subtle">
                <time className="shrink-0">
                  {new Date(selected.updatedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </time>
                <FridayButton small target={{ type: 'note', id: selected.id, title: selected.title }}/>
                {selected.contentMarkdown.trim() && (
                  <button
                    type="button"
                    className="note-option shrink-0"
                    disabled={busy}
                    title="Replace the title with the first line of this note"
                    onClick={() => {
                      edit({ title: '' });
                      void flush();
                    }}>
                    Auto title
                  </button>
                )}
                {selected.resource && (
                  <button
                    className="flex min-w-0 items-center gap-1 rounded-md bg-app-accent/10 px-2 py-1 font-medium text-app-text"
                    onClick={async () => {
                      if (await flush()) onOpenResource(selected.resource!.id);
                    }}>
                    <Link2 size={12} className="shrink-0" />
                    <span className="truncate">{selected.resource.title}</span>
                  </button>
                )}
              </div>
            </div>
            <div className="mx-3 flex flex-wrap items-center border-y border-app-border/10 py-1">
              {!preview &&
                tools.map((tool) => (
                  <button
                    key={tool.label}
                    className="note-tool"
                    title={tool.label}
                    aria-label={tool.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => format(tool.mark)}>
                    <tool.icon />
                  </button>
                ))}
              <button
                className="note-option ml-auto inline-flex items-center gap-1"
                aria-pressed={preview}
                onClick={() => setPreview(!preview)}>
                <BookOpen size={13} />
                {preview ? 'Write' : 'Preview'}
              </button>
            </div>
            {preview ? (
              <NotePreview
                key={selected.id}
                disabled={busy}
                body={body}
                onChange={(value) => edit({ contentMarkdown: value })}
              />
            ) : (
              <textarea
                ref={bodyRef}
                key={selected.id}
                aria-label="Note content"
                className="note-paper min-h-0 flex-1 resize-none bg-transparent px-5 py-4 text-[14px] leading-7 outline-none"
                maxLength={20000}
                value={body}
                readOnly={busy}
                placeholder="Write something worth keeping…"
                onChange={(e) => edit({ contentMarkdown: e.target.value })}
                onBlur={() => void flush()}
              />
            )}
            <div className="flex items-center gap-2 border-t border-app-border/10 px-4 py-2 text-[11px] text-app-subtle">
              <span role="status" className="mr-auto flex items-center gap-1">
                {status === 'Saved' ? (
                  <Check size={13} className="text-emerald-600" />
                ) : status === 'Saving…' ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : null}
                {status}
              </span>
              {words} {words === 1 ? 'word' : 'words'} ·{' '}
              {body.length >= 18000
                ? `${body.length}/20000 characters`
                : `${Math.max(1, Math.ceil(words / 220))} min read`}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
