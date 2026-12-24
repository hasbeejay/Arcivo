import { useContext, useState, type MouseEvent, type ReactNode } from 'react';
import { Ellipsis, ExternalLink, Sparkles, StickyNote, Star, Trash2 } from 'lucide-react';
import type { WorkspaceResource } from '../data/workspace';
import type { WorkspaceNote } from '../lib/notes';
import { ContextMenu, type ContextMenuEntry } from './ContextMenu';
import { Tools } from './Friday';

export function ItemMenuButton({ title }: { title: string }) {
  return (
    <button
      type="button"
      data-item-menu
      aria-label={'More actions for ' + title}
      aria-haspopup="menu"
      title="More actions"
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-app-panel/90 text-app-text shadow-sm hover:bg-app-card hover:text-app-accent focus-visible:ring-2 focus-visible:ring-app-accent">
      <Ellipsis size={16} />
    </button>
  );
}

interface Props {
  children: ReactNode;
  resources: WorkspaceResource[];
  notes: WorkspaceNote[];
  openSave: (id: string) => void;
  openNote: (id: string) => void;
  favorite: (id: string) => void;
  requestDelete: (id: string) => void;
}

// Delegate to the workspace so a menu never gets clipped by a window or scrolling pane.
export function ItemMenus({ children, resources, notes, openSave, openNote, favorite, requestDelete }: Props) {
  const tools = useContext(Tools);
  const [menu, setMenu] = useState<{ id: string; type: 'save' | 'note'; x: number; y: number } | null>(null);

  function show(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as Element;
    const trigger = target.closest('[data-item-menu]');
    if (event.type === 'click' && !trigger) return;
    const item = target.closest<HTMLElement>('[data-arcivo-save],[data-arcivo-note]');
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = (trigger ?? item).getBoundingClientRect();
    const byPointer = event.type === 'contextmenu' && (event.clientX || event.clientY);
    setMenu({
      id: item.dataset.arcivoSave ?? item.dataset.arcivoNote!,
      type: item.dataset.arcivoSave ? 'save' : 'note',
      x: byPointer ? event.clientX : rect.left,
      y: byPointer ? event.clientY : rect.bottom + 4,
    });
  }

  const save = menu?.type === 'save' ? resources.find(r => r.id === menu.id) : undefined;
  const note = menu?.type === 'note' ? notes.find(n => n.id === menu.id) : undefined;
  const items: ContextMenuEntry[] = [];
  if (menu && (save || note)) {
    const { type, id } = menu;
    const title = save?.title || note?.title || 'Untitled note';
    items.push(
      { id: 'open', label: save ? 'Open save' : 'Open note', icon: save ? ExternalLink : StickyNote,
        onSelect: () => save ? openSave(id) : openNote(id) },
      { id: 'friday', label: 'Open with FRIDAY', icon: Sparkles, iconColor: '#9180ed',
        onSelect: () => tools({ type: 'friday', target: { type, id, title } }) },
    );
    if (save) {
      for (const linked of notes.filter(n => n.resourceId === id)) {
        items.push({ id: linked.id, label: 'Ask FRIDAY about note · ' + (linked.title || 'Untitled note'),
          icon: StickyNote, onSelect: () => tools({ type: 'friday',
            target: { type: 'note', id: linked.id, title: linked.title || 'Untitled note' } }) });
      }
      items.push({ type: 'divider' }, {
        id: 'favorite', label: save.isFavorite ? 'Remove from Liked' : 'Add to Liked',
        icon: Star, onSelect: () => favorite(id),
      }, {
        id: 'delete-save', label: 'Delete save…', icon: Trash2, danger: true,
        onSelect: () => requestDelete(id),
      });
    } else if (note?.resourceId) {
      const linkedId = note.resourceId;
      items.push({ id: 'linked', label: 'Open linked save', icon: ExternalLink, onSelect: () => openSave(linkedId) });
    }
  }

  return (
    <div className="contents" onClickCapture={show} onContextMenuCapture={event => {
      // Suppress only the native context menu, never normal clicks, drags or keyboard shortcuts.
      event.preventDefault();
      show(event);
    }}>
      {children}
      {menu && items.length > 0 && (
        <ContextMenu x={menu.x} y={menu.y} items={items} onClose={() => setMenu(null)} />
      )}
    </div>
  );
}
