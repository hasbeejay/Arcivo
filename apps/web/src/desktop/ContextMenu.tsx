import { SymbolIcon } from './SymbolIcon';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { IconName } from './AppIcon';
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
      folderId?: string;
      iconColor?: string;
      app?: IconName;
      onSelect: () => void;
    };

interface ContextMenuProps {
  above?: boolean;
  x: number;
  y: number;
  items: ContextMenuEntry[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose, above = false }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    // Measure the unscaled box, even during the menu entrance animation.
    const rect = { width: el.offsetWidth, height: el.offsetHeight };
    const padding = 8;
    const left = Math.max(
      padding,
      Math.min(above ? x - rect.width / 2 : x, window.innerWidth - rect.width - padding),
    );
    const top = Math.max(
      padding,
      Math.min(above ? y - rect.height : y, window.innerHeight - rect.height - padding),
    );
    setCoords({ left, top });
  }, [x, y, items, above]);

  useLayoutEffect(() => {
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const handlePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const options = Array.from(menuRef.current?.querySelectorAll('button') ?? []);
      if (!options.length) return;
      event.preventDefault();
      const current = options.findIndex((el) => el === document.activeElement);
      options[
        (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
      ].focus();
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
      style={{
        left: coords.left,
        top: coords.top,
        transformOrigin: above ? 'bottom center' : undefined,
      }}
      className="arcivo-menu fixed z-[120] max-h-[calc(100dvh-16px)] w-max min-w-[210px] max-w-[min(340px,calc(100vw-16px))] overflow-y-auto rounded-xl border border-app-border/15 bg-app-panel/95 p-1 text-app-text shadow-2xl backdrop-blur-lg"
    >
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
                ? 'text-app-danger hover:bg-brand-berry-500/12'
                : 'text-app-text hover:bg-app-accent/12 hover:text-app-accent'
            }`}
          >
            <SymbolIcon icon={Icon} folderId={entry.folderId} color={entry.iconColor} app={entry.app} />
            <span title={entry.label} className="min-w-0 flex-1 truncate">
              {entry.label}
            </span>
            {entry.shortcut && (
              <span className="text-[9.5px] font-medium text-app-subtle">{entry.shortcut}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
