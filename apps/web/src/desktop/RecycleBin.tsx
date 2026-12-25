import { useEffect, useState } from 'react';
import { Bookmark, Folder, Layers, RotateCcw, StickyNote, Tag, Trash2 } from 'lucide-react';
import { api, apiErrorMessage } from '../lib/api';
import { SymbolIcon } from './SymbolIcon';

const types = {
  save: [Bookmark, 'Save'],
  note: [StickyNote, 'Note'],
  folder: [Folder, 'Folder'],
  collection: [Layers, 'Collection'],
  tag: [Tag, 'Tag'],
} as const;

interface Entry {
  id: string;
  kind: keyof typeof types;
  title: string;
  deletedAt: string;
}

export function RecycleBin({ refresh, revision }: { refresh: () => void; revision: string }) {
  const [items, setItems] = useState<Entry[]>();
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const reload = () => setRetry((n) => n + 1);
    window.addEventListener('arcivo:bin-change', reload);
    return () => window.removeEventListener('arcivo:bin-change', reload);
  }, []);

  useEffect(() => {
    setConfirm('');
    const controller = new AbortController();
    setError('');
    api
      .get<Entry[]>('/recycle-bin', { signal: controller.signal })
      .then(({ data }) => setItems(data))
      .catch((err) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(err));
      });
    return () => controller.abort();
  }, [retry, revision]);

  async function act(item: Entry | null, purge: boolean) {
    if (busy) return;
    setBusy(item?.id ?? 'all');
    setMessage('');
    setError('');
    try {
      if (!item) {
        await api.delete('/recycle-bin', { data: { ids: items?.map((row) => row.id) } });
        setItems([]);
        setMessage('Deleted all confirmed items.');
      } else {
        const path = '/recycle-bin/' + item.id;
        if (purge) await api.delete(path);
        else {
          await api.post(path + '/restore');
          refresh();
        }
        setItems((list) => list?.filter((row) => row.id !== item.id));
        setMessage(purge ? 'Permanently deleted.' : 'Restored “' + item.title + '”.');
      }
      setConfirm('');
      window.dispatchEvent(new Event('arcivo:bin-change'));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy('');
    }
  }

  return (
    <section aria-label="Recycle Bin" className="flex min-h-0 flex-1 flex-col text-app-text">
      <header className="flex flex-wrap items-center gap-3 border-b border-app-border/10 p-4">
        <SymbolIcon icon={Trash2} size={34} accent />
        <div className="flex-1">
          <h2 className="text-base font-bold">Recycle Bin</h2>
          <p className="text-xs text-app-muted">Restore items or delete them permanently.</p>
        </div>
        <button
          disabled={!items?.length || !!busy || confirm === 'all'}
          onClick={() => setConfirm('all')}
          className="rounded-lg border border-app-border/15 px-3 py-2 text-xs font-semibold text-app-danger hover:bg-app-danger/10 disabled:opacity-40"
        >
          Empty Bin
        </button>
      </header>
      {confirm === 'all' && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 border-b border-app-border/10 bg-app-danger/5 p-3 text-xs"
        >
          <span className="mr-auto">
            Permanently delete {items?.length} {items?.length === 1 ? 'item' : 'items'}? This cannot be
            undone.
          </span>
          <button disabled={!!busy} onClick={() => setConfirm('')}>
            Cancel
          </button>
          <button
            disabled={!!busy}
            className="arcivo-danger rounded-lg px-3 py-2 font-semibold"
            onClick={() => void act(null, true)}
          >
            {busy === 'all' ? 'Deleting…' : 'Delete all'}
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3 text-xs text-app-danger">
          {error}
          <button className="ml-2 underline" onClick={() => setRetry((n) => n + 1)}>
            Reload bin
          </button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!items && !error && <p className="p-8 text-center text-sm">Loading…</p>}
        {items?.length === 0 && (
          <div className="px-6 py-12 text-center">
            <Trash2 size={32} className="mx-auto mb-3 text-app-subtle" />
            <p className="text-sm font-semibold">Your Recycle Bin is empty</p>
            <p className="mt-1 text-xs text-app-muted">
              Deleted saves, notes, folders, collections and tags appear here.
            </p>
          </div>
        )}
        {items?.map((item) => {
          const [icon, label] = types[item.kind];
          return (
            <div
              key={item.id}
              className="flex flex-wrap items-center gap-2 border-b border-app-border/10 px-4 py-3"
            >
              <SymbolIcon icon={icon} accent size={28} />
              <div className="min-w-20 flex-1">
                <p className="truncate text-sm font-semibold" title={item.title}>
                  {item.title}
                </p>
                <p className="text-[11px] text-app-muted">
                  {label} · {new Date(item.deletedAt).toLocaleString()}
                </p>
              </div>
              {confirm === item.id ? (
                <div className="flex w-full flex-wrap items-center justify-end gap-2 text-xs">
                  <span className="mr-auto">Delete forever? This cannot be undone.</span>
                  <button disabled={!!busy} onClick={() => setConfirm('')}>
                    Cancel
                  </button>
                  <button
                    disabled={!!busy}
                    className="arcivo-danger rounded-lg px-3 py-2"
                    onClick={() => void act(item, true)}
                  >
                    Delete forever
                  </button>
                </div>
              ) : (
                <>
                  <button
                    disabled={!!busy}
                    onClick={() => void act(item, false)}
                    aria-label={'Restore ' + item.title}
                    className="flex items-center gap-1 rounded-lg bg-app-accent/10 px-2.5 py-2 text-xs font-semibold text-app-accent hover:bg-app-accent/20"
                  >
                    <RotateCcw size={13} />
                    {busy === item.id ? 'Restoring…' : 'Restore'}
                  </button>
                  <button
                    disabled={!!busy}
                    onClick={() => setConfirm(item.id)}
                    title="Delete permanently"
                    aria-label={'Delete permanently ' + item.title}
                    className="rounded-lg p-2 text-app-muted hover:text-app-danger"
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
      <footer role="status" className="truncate px-4 py-2 text-xs text-app-muted">
        {message || (items ? items.length + (items.length === 1 ? ' item' : ' items') : '')}
      </footer>
    </section>
  );
}
