import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ContextMenuEntry =
  | { type: 'divider' }
  | {
      type?: 'item';
      id: string;
      label: string;
      icon: LucideIcon;
      shortcut?: string;
      danger?: boolean;
      iconColor?: string;
      onSelect: () => void;
    };

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuEntry[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const padding = 8;
    const left = Math.min(x, Math.max(padding, window.innerWidth - rect.width - padding));
    const top = Math.min(y, Math.max(padding, window.innerHeight - rect.height - padding));
    setCoords({ left, top });
  }, [x, y, items]);

  useEffect(() => {
    const handlePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const handleResize = () => onClose();

    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      onContextMenu={(event) => event.preventDefault()}
      style={{ left: coords.left, top: coords.top }}
      className="fixed z-[120] min-w-[210px] rounded-xl border border-app-border/15 bg-app-panel/95 p-1 text-app-text shadow-2xl backdrop-blur-2xl animate-in fade-in zoom-in-95 duration-100">
      {items.map((entry, index) => {
        if (entry.type === 'divider') {
          return <div key={`div-${index}`} className="my-1 h-px bg-app-border/10" />;
        }
        const Icon = entry.icon;
        return (
          <button
            key={entry.id}
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              entry.onSelect();
            }}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors ${
              entry.danger
                ? 'text-brand-berry-600 hover:bg-brand-berry-500/12 dark:text-brand-coral-300'
                : 'text-app-text hover:bg-app-accent/12 hover:text-app-accent'
            }`}>
            <Icon
              className={`h-3.5 w-3.5 shrink-0 ${entry.danger ? '' : 'text-app-subtle'}`}
              style={entry.iconColor ? { color: entry.iconColor } : undefined}
            />
            <span className="min-w-0 flex-1 truncate">{entry.label}</span>
            {entry.shortcut && (
              <span className="text-[9.5px] font-medium text-app-subtle">{entry.shortcut}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
