import {
  Clock,
  FolderOpen,
  Minus,
  Moon,
  Plus,
  SquarePen,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { ContextMenu, type ContextMenuEntry } from './ContextMenu';
import { useRef, useState } from 'react';
import { useDockMotion } from './useDockMotion';
import { AppIcon, type IconName } from './AppIcon';
import type { DesktopWindowState, FinderLocation } from './types';

interface DockAction {
  id: string;
  label: string;
  icon: IconName;
  active?: boolean;
  onClick: () => void;
}
interface DockProps {
  compact: boolean;
  smallIcons: boolean;
  magnify: boolean;
  windows: DesktopWindowState[];
  onOpenFinder: (location?: FinderLocation) => void;
  onOpenSettings: () => void;
  onOpenNotes: () => void;
  onOpenFriday: () => void;
  onOpenSpotlight: () => void;
  onNewSave: () => void;
  onRestoreWindow: (id: string) => void;
  onMinimizeWindow: (id: string) => void;
  onCloseWindow: (id: string) => void;
  onNewNote: () => void;
  fridayAction: (item: DesktopWindowState) => { title: string; run: () => void } | undefined;
  onToggleTheme: () => void;
}

export function Dock({
  compact,
  smallIcons,
  magnify,
  windows,
  onOpenFinder,
  onOpenSettings,
  onOpenNotes,
  onOpenFriday,
  onOpenSpotlight,
  onNewSave,
  onRestoreWindow,
  onMinimizeWindow,
  onCloseWindow,
  onNewNote,
  fridayAction,
  onToggleTheme,
}: DockProps) {
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const minimized = windows.filter((w) => w.minimized);
  const layout = minimized.map((w) => w.id).join(',');
  const small = compact || smallIcons;
  useDockMotion(dockRef, layout, small, magnify && !compact);

  const primary: DockAction[] = [
    {
      id: 'finder',
      label: 'Finder',
      icon: 'finder',
      active: windows.some((w) => w.app === 'finder'),
      onClick: () => onOpenFinder(),
    },
    {
      id: 'new-save',
      label: 'New Save',
      icon: 'new-save',
      onClick: onNewSave,
    },
    {
      id: 'notes',
      label: 'Notes',
      icon: 'notes',
      active: windows.some((w) => w.app === 'notes'),
      onClick: onOpenNotes,
    },
    {
      id: 'spotlight',
      label: 'Spotlight',
      icon: 'spotlight',
      onClick: onOpenSpotlight,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: 'settings',
      active: windows.some((w) => w.app === 'settings'),
      onClick: onOpenSettings,
    },
    {
      id: 'friday',
      label: 'FRIDAY',
      icon: 'friday',
      active: windows.some(w => w.app === 'friday'),
      onClick: onOpenFriday,
    },
  ];

  const actions: DockAction[] = [
    ...primary.filter((action) => action.id !== 'spotlight' || compact),
    ...minimized.map((item) => ({
      id: item.id,
      label: `Restore ${item.title}`,
      icon: item.app,
      onClick: () => onRestoreWindow(item.id),
    })),
  ];

  const selected = actions.find((action) => action.id === menu?.id);
  const entries: ContextMenuEntry[] = [];
  if (selected) {
    const slot = minimized.find((w) => w.id === selected.id);
    entries.push({
      id: 'open',
      label: slot
        ? selected.label
        : selected.id === 'new-save'
          ? 'Archive a link'
          : 'Open ' + selected.label,
      icon: FolderOpen, app: selected.icon,
      onSelect: selected.onClick,
    });
    if (selected.id === 'finder') {
      entries.push(
        {
          id: 'new',
          label: 'New Finder window',
          icon: Plus,
          onSelect: () => onOpenFinder({ type: 'smart', id: 'all' }),
        },
        {
          id: 'recent',
          label: 'Recent saves',
          icon: Clock,
          onSelect: () => onOpenFinder({ type: 'smart', id: 'recent' }),
        },
        {
          id: 'liked',
          label: 'Liked saves',
          icon: Star,
          onSelect: () => onOpenFinder({ type: 'smart', id: 'liked' }),
        },
      );
    }
    if (selected.id === 'new-save' || selected.id === 'notes') {
      entries.push({ id: 'write', label: 'New note', icon: SquarePen, onSelect: onNewNote });
    }
    if (selected.id === 'spotlight' || selected.id === 'notes') {
      entries.push({
        id: 'browse',
        label: 'Browse notes in Finder',
        icon: FolderOpen,
        onSelect: () => onOpenFinder({ type: 'smart', id: 'notes' }),
      });
    }
    if (selected.id === 'settings') {
      entries.push({ id: 'theme', label: 'Switch appearance', icon: Moon, onSelect: onToggleTheme });
    }
    const matching = windows.filter((w) => w.app === selected.id).sort((a, b) => b.z - a.z);
    const current = slot ?? matching[0];
    if (current) {
      const friday = fridayAction(current);
      if (friday) {
        entries.push({
          id: 'friday',
          label: 'Open with FRIDAY · ' + friday.title,
          icon: Sparkles,
          app: 'friday',
          onSelect: friday.run,
        });
      }
      entries.push({ type: 'divider' });
      if (!slot) {
        for (const w of matching) {
          entries.push({
            id: w.id,
            label: (w.minimized ? 'Restore ' : 'Show ') + w.title,
            icon: FolderOpen, app: w.app,
            onSelect: () => onRestoreWindow(w.id),
          });
        }
      }
      if (!current.minimized) {
        entries.push({
          id: 'minimize',
          label: 'Minimize window',
          icon: Minus,
          onSelect: () => onMinimizeWindow(current.id),
        });
      }
      entries.push({
        id: 'close',
        label: 'Close window',
        icon: X,
        onSelect: () => onCloseWindow(current.id),
      });
    }
  }

  return (
    <>
      <div
        ref={dockRef}
        role="navigation"
        aria-label="Arcivo dock"
        onScroll={() => setMenu(null)}
        className={`arcivo-dock absolute left-1/2 z-50 flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-end rounded-[22px] ${
          small ? 'bottom-1.5 gap-1 px-2 pb-1 pt-2' : 'bottom-2.5 gap-2 px-3 pb-1 pt-2'
        }`}
      >
        <div data-plate className="glass-dock absolute inset-0 rounded-[inherit]" />
        {actions.map((action) => {
          const slot = minimized.find((w) => w.id === action.id);
          return (
            <DockButton
              key={action.id}
              action={action}
              compact={compact}
              small={small}
              divider={!!slot && slot === minimized[0]}
              windowId={slot?.id}
              menuOpen={menu?.id === action.id}
              onMenu={(element) => {
                const bounds = element.getBoundingClientRect();
                setMenu({ id: action.id, x: bounds.left + bounds.width / 2, y: bounds.top - 8 });
              }}
            />
          );
        })}
      </div>
      {menu && selected && (
        <ContextMenu above x={menu.x} y={menu.y} items={entries} onClose={() => setMenu(null)} />
      )}
    </>
  );
}

function DockDivider({ compact }: { compact: boolean }) {
  return (
    <span
      data-divider
      aria-hidden="true"
      className={`relative mb-1 w-px shrink-0 self-center bg-app-border/20 ${compact ? 'h-7' : 'h-9'}`}
    />
  );
}

function DockButton({
  action,
  compact,
  small,
  windowId,
  divider,
  menuOpen,
  onMenu,
}: {
  divider: boolean;
  menuOpen: boolean;
  onMenu: (element: HTMLElement) => void;
  action: DockAction;
  compact: boolean;
  small: boolean;
  windowId?: string;
}) {
  const iconRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      {divider && <DockDivider compact={small} />}
      <div
        onContextMenu={(event) => {
          event.preventDefault();
          onMenu(iconRef.current!);
        }}
        data-dock-item
        data-window-slot={windowId}
        className={`group relative flex shrink-0 flex-col items-center ${small ? 'w-9' : 'w-12'}`}
      >
        <button
          type="button"
          ref={iconRef}
          onClick={action.onClick}
          onKeyDown={(event) => {
            if (event.key === 'ArrowUp' || (event.shiftKey && event.key === 'F10')) {
              event.preventDefault();
              onMenu(event.currentTarget);
            }
          }}
          aria-label={action.label}
          className={`dock-magnify relative flex aspect-square w-full items-center justify-center rounded-[25%] text-white active:brightness-75 ${windowId ? 'dock-mini' : 'dock-app'}`}
        >
          {windowId && <span className="dock-preview" aria-hidden="true" />}
          <AppIcon
            name={action.icon}
            size={windowId ? 21 : small ? 36 : 48}
            className={windowId ? 'absolute -bottom-0.5 -right-0.5 drop-shadow-sm' : ''}
          />
        </button>
        <span
          aria-hidden="true"
          className={`mt-1 h-1 w-1 rounded-full ${action.active ? 'bg-app-text/80' : ''}`}
        />
        {!menuOpen && !compact && (
          <span
            aria-hidden="true"
            className="dock-caption pointer-events-none absolute max-w-44 truncate rounded-lg border border-app-border/15 bg-app-panel/95 px-2.5 py-1 text-xs font-medium text-app-text opacity-0 shadow-lg group-hover:opacity-100 group-focus-within:opacity-100"
          >
            {action.label}
          </span>
        )}
      </div>
    </>
  );
}
