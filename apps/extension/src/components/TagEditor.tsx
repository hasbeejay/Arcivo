import { useState, type KeyboardEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { parseTags } from '../lib/metadata';
import { cx } from '../ui';

interface TagEditorProps {
  value: string[];
  onChange: (next: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  max?: number;
  disabled?: boolean;
  id?: string;
}

export function TagEditor({
  value,
  onChange,
  suggestions = [],
  placeholder = 'Add a tag and press Enter',
  max = 10,
  disabled = false,
  id,
}: TagEditorProps) {
  const [draft, setDraft] = useState('');

  const addTags = (raw: string | string[]) => {
    const merged = parseTags([...value, ...(Array.isArray(raw) ? raw : [raw])]);
    onChange(merged.slice(0, max));
  };

  const commitDraft = () => {
    if (!draft.trim()) return;
    addTags(draft);
    setDraft('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',' || event.key === 'Tab') {
      if (event.key === 'Tab' && !draft.trim()) return;
      event.preventDefault();
      commitDraft();
    } else if (event.key === 'Backspace' && !draft && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  const handleDraftChange = (next: string) => {
    if (next.includes(',')) {
      const parts = next.split(',');
      const trailing = parts.pop() ?? '';
      addTags(parts);
      setDraft(trailing.trimStart());
      return;
    }
    setDraft(next);
  };

  const lower = draft.trim().toLowerCase();
  const available = suggestions
    .map((name) => name.trim().toLowerCase())
    .filter((name, index, list) => name && list.indexOf(name) === index)
    .filter((name) => !value.includes(name))
    .filter((name) => !lower || name.includes(lower))
    .slice(0, 6);

  const atLimit = value.length >= max;

  return (
    <div>
      <div
        className={cx(
          'flex min-h-[38px] flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2 py-1.5 transition focus-within:border-brand-berry-500/60 focus-within:bg-white/[0.06] focus-within:ring-1 focus-within:ring-brand-berry-500/40',
          disabled && 'opacity-60',
        )}
      >
        {value.map((tag) => (
          <span
            key={tag}
            className="inline-flex max-w-full items-center gap-1 rounded-full border border-brand-sage-400/30 bg-brand-sage-400/10 py-0.5 pl-2 pr-1 text-[10px] font-medium text-brand-sage-200"
          >
            <span className="truncate">#{tag}</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(value.filter((entry) => entry !== tag))}
              aria-label={`Remove tag ${tag}`}
              className="rounded-full p-0.5 text-brand-sage-300/80 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed"
            >
              <X className="h-2.5 w-2.5" aria-hidden="true" />
            </button>
          </span>
        ))}
        {!atLimit && (
          <input
            id={id}
            type="text"
            value={draft}
            disabled={disabled}
            onChange={(event) => handleDraftChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={commitDraft}
            maxLength={30}
            placeholder={value.length === 0 ? placeholder : 'Add tag…'}
            aria-label="Add tag"
            className="min-w-[90px] flex-1 bg-transparent px-1 py-0.5 text-xs text-brand-ink-50 outline-none placeholder:text-brand-ink-400 disabled:cursor-not-allowed"
          />
        )}
      </div>
      {available.length > 0 && !disabled && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {available.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => addTags(name)}
              className="inline-flex items-center gap-0.5 rounded-full border border-white/[0.07] bg-white/[0.02] px-1.5 py-0.5 text-[9.5px] font-medium text-brand-ink-300 transition-colors hover:border-brand-sage-400/40 hover:bg-brand-sage-400/10 hover:text-brand-sage-200"
            >
              <Plus className="h-2.5 w-2.5" aria-hidden="true" />
              {name}
            </button>
          ))}
        </div>
      )}
      {atLimit && <p className="mt-1 text-[9.5px] text-brand-ink-400">Up to {max} tags per save.</p>}
    </div>
  );
}
