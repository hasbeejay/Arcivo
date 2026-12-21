import { useLayoutEffect, useRef, useState } from 'react';
import { useDockMotion } from './useDockMotion';
import { GENIE_MS } from './genie';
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
  windows: DesktopWindowState[];
  onOpenFinder: (location?: FinderLocation) => void;
  onOpenSettings: () => void;
  onOpenNotes: () => void;
  onOpenSpotlight: () => void;
  onNewSave: () => void;
  onRestoreWindow: (id: string) => void;
}

export function Dock({
  compact,
  windows,
  onOpenFinder,
  onOpenSettings,
  onOpenNotes,
  onOpenSpotlight,
  onNewSave,
  onRestoreWindow,
}: DockProps) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  // Keep the source slot until the returning window has cleared the shelf.
  const [slots, setSlots] = useState<string[]>([]);
  const minimized = windows.filter((w) => w.minimized || slots.includes(w.id));
  const layout = minimized.map((w) => w.id).join(',');
  useDockMotion(dockRef, layout, compact);
  const ids = windows
    .filter((w) => w.minimized)
    .map((w) => w.id)
    .join(',');
  useLayoutEffect(() => {
    const current = ids ? ids.split(',') : [];
    setSlots((previous) => [...new Set([...previous, ...current])]);
    const timer = window.setTimeout(() => setSlots(current), GENIE_MS + 32);
    return () => window.clearTimeout(timer);
  }, [ids]);

  const primary: DockAction[] = [
    {
      id: 'finder',
      label: 'Finder',
      icon: 'finder',
      active: windows.some((w) => w.app === 'finder'),
      onClick: () => onOpenFinder(),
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
      id: 'new-save',
      label: 'New Save',
      icon: 'new-save',
      onClick: onNewSave,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: 'settings',
      active: windows.some((w) => w.app === 'settings'),
      onClick: onOpenSettings,
    },
  ];

  return (
    <div
      ref={dockRef}
      role="navigation"
      aria-label="Arcivo dock"
      className={`arcivo-dock absolute left-1/2 z-50 flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-end rounded-[22px] ${
        compact ? 'bottom-1.5 gap-1 px-2 pb-1 pt-2' : 'bottom-2.5 gap-2 px-3 pb-1 pt-2'
      }`}>
      <div data-plate className="glass-dock absolute inset-0 rounded-[inherit]" />
      {primary
        .filter((action) => action.id !== 'spotlight' || compact)
        .map((action) => (
          <DockButton key={action.id} action={action} compact={compact} />
        ))}

      {minimized.length > 0 && <DockDivider compact={compact} />}

      {minimized.map((item) => (
        <DockButton
          key={item.id}
          windowId={item.id}
          returning={!item.minimized}
          action={{
            id: item.id,
            label: `Restore ${item.title}`,
            icon: item.app,
            onClick: () => onRestoreWindow(item.id),
          }}
          compact={compact}
        />
      ))}
    </div>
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
  windowId,
  returning,
}: {
  action: DockAction;
  compact: boolean;
  windowId?: string;
  returning?: boolean;
}) {
  return (
    <div
      data-dock-item
      data-window-slot={windowId}
      className={`group relative flex shrink-0 flex-col items-center ${compact ? 'w-9' : 'w-12'}`}>
      <button
        type="button"
        disabled={returning}
        onClick={action.onClick}
        aria-label={action.label}
        className={`dock-magnify relative flex aspect-square w-full items-center justify-center rounded-[25%] text-white active:brightness-75 disabled:opacity-0 ${windowId ? 'dock-mini' : 'dock-app'}`}>
        {windowId && <span className="dock-preview" aria-hidden="true" />}
        <AppIcon name={action.icon} size={windowId ? 21 : compact ? 36 : 48}
          className={windowId ? 'absolute -bottom-0.5 -right-0.5 drop-shadow-sm' : ''} />
      </button>
      <span
        aria-hidden="true"
        className={`mt-1 h-1 w-1 rounded-full ${action.active ? 'bg-app-text/80' : ''}`}
      />
      {!compact && !returning && (
        <span
          aria-hidden="true"
          className="dock-caption pointer-events-none absolute max-w-44 truncate rounded-lg border border-app-border/15 bg-app-panel/95 px-2.5 py-1 text-xs font-medium text-app-text opacity-0 shadow-lg group-hover:opacity-100 group-focus-within:opacity-100">
          {action.label}
        </span>
      )}
    </div>
  );
}
