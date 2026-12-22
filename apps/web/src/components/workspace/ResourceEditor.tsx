import { categories, type ResourceKind } from '../../data/workspace';
import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Loader2, X } from 'lucide-react';
import type { WorkspaceFolder, WorkspaceResource } from '../../data/workspace';
import type { UpdateResourceInput } from '../../lib/resources';

const field =
  'mt-1.5 block w-full rounded-xl border border-app-border/15 bg-app-card/80 px-3 py-2.5 text-[13px] font-normal text-app-text outline-none transition focus:border-app-accent focus:ring-2 focus:ring-app-accent/15';

export function ResourceEditor({
  focusNote,
  resource,
  folders,
  busy,
  onCancel,
  onSave,
}: {
  focusNote: boolean;
  resource: WorkspaceResource;
  folders: WorkspaceFolder[];
  busy: boolean;
  onCancel: () => void;
  onSave: (input: UpdateResourceInput) => void;
}) {
  const [tags, setTags] = useState(resource.tags);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState(resource.note?.body ?? '');

  function commitTags() {
    const additions = pending
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const next = [...new Set([...tags, ...additions])];
    if (next.length > 10 || next.some((tag) => tag.length > 30)) {
      setError('Use up to 10 tags, each 30 characters or fewer.');
      return;
    }
    setError('');
    setTags(next);
    setPending('');
    return next;
  }

  return (
    <motion.form
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      onSubmit={(event) => {
        event.preventDefault();
        const next = commitTags();
        if (!next || busy) return;
        const data = new FormData(event.currentTarget);
        const title = String(data.get('title')).trim();
        if (!title) return setError('Enter a title for this link.');
        if (resource.note && !note.trim() && note !== resource.note.body)
          return setError('To remove this note, delete it in Notes.');
        const description = String(data.get('description')).trim();
        const folderId = String(data.get('folder'));
        const kind = data.get('kind') as ResourceKind;
        const changes: UpdateResourceInput = {
          ...(kind !== resource.kind ? { kind } : {}),
          ...(title !== resource.title ? { title } : {}),
          ...(description !== resource.description ? { description } : {}),
          ...(folderId !== resource.folderId ? { folderId: folderId || null } : {}),
          ...(next.length !== resource.tags.length || next.some((t) => !resource.tags.includes(t))
            ? { tags: next }
            : {}),
          ...(note !== (resource.note?.body ?? '') ? { note } : {}),
        };
        if (Object.keys(changes).length) onSave(changes);
        else onCancel();
      }}>
      <fieldset disabled={busy} className="space-y-4 text-xs font-semibold text-app-muted">
        <label className="block">
          Title
          <input
            autoFocus={!focusNote}
            required
            name="title"
            maxLength={300}
            defaultValue={resource.title}
            className={field}
          />
        </label>
        <label className="block">
          Description
          <textarea
            name="description"
            rows={3}
            maxLength={1200}
            defaultValue={resource.description}
            className={field}
          />
        </label>
        <label className="block">
          Category
          <select name="kind" defaultValue={resource.kind} className={field}>
            {Object.entries(categories).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="block">
          Folder
          <select name="folder" defaultValue={resource.folderId} className={field}>
            <option value="">Unfiled</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
        </label>
        <div>
          <label htmlFor="edit-tags">Tags</label>
          <div className="mt-1.5 flex flex-wrap gap-1.5 rounded-xl border border-app-border/15 bg-app-card/80 p-2 focus-within:border-app-accent">
            {tags.map((tag) => (
              <motion.button
                type="button"
                key={tag}
                initial={{ scale: 0.9 }}
                animate={{ scale: 1 }}
                aria-label={`Remove tag ${tag}`}
                onClick={() => setTags(tags.filter((t) => t !== tag))}
                className="flex items-center gap-1 rounded-lg bg-app-accent/10 px-2 py-1 text-app-accent hover:bg-app-accent/20">
                {tag}
                <X size={12} />
              </motion.button>
            ))}
            <input
              id="edit-tags"
              value={pending}
              onChange={(e) => setPending(e.target.value)}
              placeholder="Separate tags with commas"
              className="min-w-0 flex-1 basis-40 bg-transparent p-1 font-normal text-app-text outline-none"
              onKeyDown={(e) => {
                if (!e.nativeEvent.isComposing && (e.key === 'Enter' || e.key === ',')) {
                  e.preventDefault();
                  commitTags();
                }
              }}
            />
          </div>
        </div>
        <label className="block">
          Your note
          <textarea
            autoFocus={focusNote}
            rows={4}
            maxLength={2000}
            className={field}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What do you want to remember?"
          />
        </label>
        {error && (
          <p role="alert" className="text-rose-500">
            {error}
          </p>
        )}
        <div className="sticky bottom-0 flex gap-2 bg-app-panel/95 py-3 backdrop-blur">
          <button type="button" onClick={onCancel} className="rounded-xl px-4 hover:bg-app-hover/10">
            Cancel
          </button>
          <button className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-berry-600 py-3 text-white hover:bg-brand-berry-700">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save changes
          </button>
        </div>
      </fieldset>
    </motion.form>
  );
}
