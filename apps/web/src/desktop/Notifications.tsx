import { useState, useEffect, useId, useRef, forwardRef, useImperativeHandle } from 'react';
import { Bell, CheckCircle2, AlertCircle, Moon, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { dailyReminders, reminderCandidates, type ReminderKind, type Visits } from './reminders';
import type { WorkspaceResource } from '../data/workspace';
import type { WorkspaceNote } from '../lib/notes';
import { MENUBAR_HEIGHT } from './types';

type Notice = {
  id: string;
  title: string;
  body: string;
  tone: 'success' | 'error';
  at: number;
  target?: string;
  read: boolean;
  kind?: ReminderKind;
};
export type Notify = (title: string, body: string, tone?: Notice['tone'], target?: string) => void;
type History = { quiet: boolean; list: Notice[]; visits?: Visits; suggested?: Visits };
function restore(key: string): History {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null');
    if (
      Array.isArray(data?.list) &&
      data.list.every(
        (n: Notice) => typeof n?.title === 'string' && typeof n.body === 'string' && Number.isFinite(n.at),
      )
    )
      return data;
  } catch {
    /* Storage may be disabled. */
  }
  return { quiet: false, list: [] };
}
export const Notifications = forwardRef<
  Notify,
  {
    account: string;
    open: boolean;
    close: () => void;
    badge: (n: number) => void;
    visit: (id: string) => void;
    resources: WorkspaceResource[];
    notes: WorkspaceNote[];
    now: number;
    laterIds: Set<string>;
    ready: boolean;
    viewedSave: string | null;
    viewedNote?: string;
    openNote: (id: string) => void;
  }
>(function Notifications(
  {
    account,
    open,
    close,
    badge,
    visit,
    resources,
    notes,
    now,
    laterIds,
    ready,
    viewedSave,
    viewedNote,
    openNote,
  },
  ref,
) {
  const key = 'arcivo.activity.v2.' + account;
  const instance = useId();
  const counter = useRef(0);
  const [history, set] = useState(() => restore(key));
  const { quiet, list } = history;
  function recordVisit(id: string) {
    set((prev) => ({ ...prev, visits: { ...prev.visits, [id]: Date.now() } }));
  }
  useEffect(() => {
    if (viewedSave) recordVisit(viewedSave);
  }, [viewedSave]);
  useEffect(() => {
    if (viewedNote) recordVisit('note:' + viewedNote);
  }, [viewedNote]);
  useEffect(() => {
    function follow(e: MouseEvent) {
      if (e.type === 'auxclick' && e.button !== 1) return;
      const link = e.target instanceof Element && e.target.closest('a[href]');
      if (!link) return;
      const save = resources.find((r) => r.url === link.getAttribute('href'));
      if (save) recordVisit(save.id);
    }
    document.addEventListener('click', follow, true);
    document.addEventListener('auxclick', follow, true);
    return () => {
      document.removeEventListener('click', follow, true);
      document.removeEventListener('auxclick', follow, true);
    };
  }, [resources]);

  useEffect(() => {
    if (!account || !ready) return;
    set((prev) => {
      const candidates = reminderCandidates(resources, notes, prev.visits ?? {}, now, laterIds);
      const suggested = { ...prev.suggested };
      const existing = prev.list.filter(
        (n) =>
          !n.kind ||
          (now - n.at < 86400000 && candidates.some((r) => r.target === n.target && r.kind === n.kind)),
      );
      const additions = dailyReminders(candidates, suggested, now).map((r) => {
        suggested[r.kind] = suggested[r.target] = now;
        return { ...r, id: r.kind + ':' + now, at: now, read: open, tone: 'success' as const };
      });
      if (!additions.length && existing.length === prev.list.length) return prev;
      return { ...prev, suggested, list: [...additions, ...existing].slice(0, 50) };
    });
  }, [account, ready, resources, notes, history.visits, now, laterIds, open]);
  const [banner, show] = useState<Notice | null>(null);
  const panel = useRef<HTMLElement>(null);
  const dismiss = () => show(null);
  useImperativeHandle(
    ref,
    () =>
      (title, body, tone = 'success', target) => {
        const n = {
          id: instance + Date.now() + ++counter.current,
          title,
          body,
          tone,
          target,
          at: Date.now(),
          read: open,
        };
        set((prev) => ({ ...prev, list: [n, ...prev.list].slice(0, 50) }));
        if (!quiet && !open) show(n);
      },
    [open, quiet],
  );
  useEffect(() => {
    badge(list.filter((n) => !n.read).length);
    try {
      if (account) localStorage.setItem(key, JSON.stringify(history));
    } catch {
      /* Keep history in memory. */
    }
  }, [history, list, key, account, badge]);
  useEffect(() => {
    if (!banner) return;
    const timer = window.setTimeout(dismiss, 4500);
    return () => window.clearTimeout(timer);
  }, [banner]);
  useEffect(() => {
    if (!open) return;
    dismiss();
    set((prev) => ({ ...prev, list: prev.list.map((n) => ({ ...n, read: true })) }));
    panel.current?.focus();
  }, [open]);
  function card(n: Notice, floating = false) {
    const noteId = n.kind === 'note' ? n.target?.slice(5) : undefined;
    const active = noteId
      ? notes.some((note) => note.id === noteId)
      : resources.some((r) => r.id === n.target);
    const Icon = n.kind ? Bell : n.tone === 'error' ? AlertCircle : CheckCircle2;
    return (
      <div
        key={n.id}
        className="group flex items-start gap-3 rounded-2xl border border-app-border/10 bg-app-panel/95 p-3 shadow-lg backdrop-blur-2xl"
      >
        <span
          className={
            'rounded-xl p-2 text-white ' +
            (n.tone === 'error' ? 'bg-rose-500' : 'bg-gradient-to-br from-violet-500 to-indigo-600')
          }
        >
          <Icon size={16} />
        </span>
        <button
          disabled={!active}
          className="min-w-0 flex-1 text-left enabled:hover:text-app-accent"
          onClick={() => {
            if (n.target) {
              dismiss();
              close();
              if (noteId) openNote(noteId);
              else visit(n.target);
              set((s) => ({
                ...s,
                list: s.list.map((i) => (i.id === n.id ? { ...i, read: true } : i)),
              }));
            }
          }}
        >
          <span className="flex items-center justify-between text-[10px] font-semibold text-app-muted">
            <span>ARCIVO</span>
            <time>
              {new Date(n.at).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </time>
          </span>
          <strong className="mt-1 block text-xs">{n.title}</strong>
          <span className="line-clamp-2 break-words text-[11px] text-app-muted">{n.body}</span>
        </button>
        <button
          aria-label={floating ? 'Dismiss banner' : 'Remove notification'}
          className="rounded-full bg-app-hover/5 p-1 hover:bg-app-hover/15"
          onClick={() =>
            floating ? dismiss() : set((s) => ({ ...s, list: s.list.filter((i) => i.id !== n.id) }))
          }
        >
          <X size={12} />
        </button>
      </div>
    );
  }
  return (
    <div className="text-app-text">
      <AnimatePresence>
        {banner && !open && (
          <motion.div
            key={banner.id}
            role="status"
            initial={{ opacity: 0, x: 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 60 }}
            className="fixed right-3 top-10 z-[110] w-[min(356px,calc(100vw-24px))]"
          >
            {card(banner, true)}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <motion.div
            key="center"
            className="fixed inset-x-0 bottom-0 z-[75] bg-black/10"
            style={{ top: MENUBAR_HEIGHT }}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) close();
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.aside
              ref={panel}
              tabIndex={-1}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  close();
                }
              }}
              aria-label="Notification Center"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="absolute right-2 top-2 max-h-[calc(100dvh-50px)] w-[min(370px,calc(100vw-16px))] overflow-y-auto rounded-3xl border border-app-border/10 bg-app-panel/85 p-3 shadow-2xl outline-none backdrop-blur-2xl"
            >
              <div className="flex items-center gap-2 p-2">
                <Bell size={16} />
                <h2 className="flex-1 text-sm font-bold">Notification Center</h2>
                <button aria-label="Close notifications" onClick={close}>
                  <X size={16} />
                </button>
              </div>
              <div className="mb-3 flex items-center justify-between px-1 text-xs">
                <button
                  className="flex items-center gap-2 rounded-full bg-app-hover/10 px-3 py-2 aria-pressed:bg-indigo-600 aria-pressed:text-white"
                  aria-pressed={quiet}
                  onClick={() => set((s) => ({ ...s, quiet: !s.quiet }))}
                >
                  <Moon size={14} />
                  Do Not Disturb
                </button>
                {list.length > 0 && (
                  <button
                    className="p-2 text-app-muted hover:text-app-text"
                    onClick={() => set((s) => ({ ...s, list: [] }))}
                  >
                    Clear all
                  </button>
                )}
              </div>
              {quiet && (
                <p className="mb-3 px-2 text-xs text-app-muted">
                  Banners paused. Activity still appears here.
                </p>
              )}
              {list.length ? (
                <div className="space-y-2">{list.map((n) => card(n))}</div>
              ) : (
                <p className="py-12 text-center text-xs text-app-muted">No notifications</p>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
