import { useCallback, useEffect, useRef, useState } from 'react';
import { apiErrorMessage } from '../lib/api';
import {
  createNote,
  deleteNote,
  fetchNotes,
  updateNote,
  type WorkspaceNote,
  type CreateNoteInput,
} from '../lib/notes';

type Change = Partial<Pick<WorkspaceNote, 'title' | 'contentMarkdown' | 'resourceId' | 'resource'>>;

export function useNotebook(revision: number, onChanged: (saved?: WorkspaceNote) => void) {
  const [notes, setNotes] = useState<WorkspaceNote[]>([]);
  const [id, setId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'Saved' | 'Editing' | 'Saving…' | 'Retry save'>('Saved');
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const pending = useRef<WorkspaceNote | null>(null);
  const linkChanged = useRef(false);
  const running = useRef<Promise<boolean> | null>(null);
  const timer = useRef<number>();
  const changed = useRef(onChanged);
  changed.current = onChanged;
  const selected = notes.find((note) => note.id === id);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const request = ++generation.current;
    try {
      const data = await fetchNotes();
      if (request !== generation.current) return;
      setLoadError('');
      const draft = pending.current;
      setNotes(data.map((note) => (note.id === draft?.id ? draft : note)));
      setId((current) => (data.some((note) => note.id === current) ? current : (data[0]?.id ?? '')));
    } catch (err) {
      if (request === generation.current) setLoadError(apiErrorMessage(err));
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, revision]);

  // Send one version at a time. Keystrokes during a request replace the queued
  // version, so an older response cannot overwrite the current editor.
  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current);
    if (running.current) return running.current;
    if (!pending.current) return Promise.resolve(true);
    const save = async () => {
      setStatus('Saving…');
      try {
        while (pending.current) {
          const draft: WorkspaceNote = pending.current;
          const saved = await updateNote(draft.id, {
            title: draft.title.trim() || 'Untitled note',
            contentMarkdown: draft.contentMarkdown,
            ...(linkChanged.current ? { resourceId: draft.resourceId } : {}),
          });
          if (pending.current !== draft) continue;
          pending.current = null;
          generation.current++;
          setNotes((list) => [saved, ...list.filter((n) => n.id !== saved.id)]);
          if (linkChanged.current) changed.current();
          else if (saved.resourceId) changed.current(saved);
          linkChanged.current = false;
        }
        setStatus('Saved');
        setError('');
        return true;
      } catch (err) {
        setError(apiErrorMessage(err));
        setStatus('Retry save');
        return false;
      }
    };
    running.current = save().finally(() => {
      running.current = null;
    });
    return running.current;
  }, []);

  useEffect(() => {
    const leave = () => {
      if (document.hidden) void flush();
    };
    document.addEventListener('visibilitychange', leave);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      void flush();
    };
  }, [flush]);

  function edit(change: Change) {
    if (!selected || busy) return;
    const draft = { ...(pending.current ?? selected), ...change };
    if ('resourceId' in change) linkChanged.current = true;
    pending.current = draft;
    setNotes((list) => list.map((note) => (note.id === draft.id ? draft : note)));
    setStatus('Editing');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 650);
  }

  async function navigate(
    action: 'create' | 'select' | 'delete',
    nextId = '',
    template?: CreateNoteInput,
  ) {
    if (busy || loading) return;
    setBusy(true);
    try {
      if (!(await flush())) return;
      setError('');
      if (action === 'select') setId(nextId);
      if (action === 'create') {
        const created = await createNote(template);
        generation.current++;
        setNotes((list) => [created, ...list]);
        setId(created.id);
      }
      if (action === 'delete' && selected) {
        await deleteNote(selected.id);
        generation.current++;
        setNotes((list) => list.filter((n) => n.id !== id));
        setId(notes.find((n) => n.id !== id)?.id ?? '');
        if (selected.resourceId) changed.current();
      }
      return true;
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return { notes, selected, loading, busy, status, loadError, error: error || loadError, edit, flush, navigate, load };
}
