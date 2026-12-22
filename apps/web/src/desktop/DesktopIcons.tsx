import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Folder as FolderIcon } from 'lucide-react';
import { AppIcon, type IconName } from './AppIcon';
import type { WorkspaceFolder } from '../data/workspace';
import type { FinderLocation } from './types';

interface DesktopIconsProps {
  folders: WorkspaceFolder[];
  counts: { all: number; liked: number; recent: number; notes: number };
  folderCounts: Record<string, number>;
  layoutCommand?: { kind: 'sort' | 'reset'; seq: number } | null;
  onOpenFinder: (location: FinderLocation) => void;
  onOpenNotes: () => void;
  onMoveResource: (resourceId: string, folderId: string) => void;
  onDesktopContextMenu: (event: React.MouseEvent) => void;
  onSummarizeFolder: (folder: WorkspaceFolder) => void;
  onFolderContextMenu: (folder: WorkspaceFolder, event: React.MouseEvent) => void;
}

interface DesktopItem {
  id: string;
  label: string;
  count: number;
  icon?: IconName;
  folderColor?: string;
  open: () => void;
}

interface Position {
  x: number;
  y: number;
}

const POSITION_KEY = 'arcivo.desktop-positions';
const ITEM_WIDTH = 84;
const ITEM_HEIGHT = 88;
const COLUMN_STEP = 92;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function readPositions(): Record<string, Position> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(POSITION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Position>;
    if (!parsed || typeof parsed !== 'object') return {};
    const safe: Record<string, Position> = {};
    Object.entries(parsed).forEach(([id, value]) => {
      if (value && Number.isFinite(value.x) && Number.isFinite(value.y)) {
        safe[id] = { x: value.x, y: value.y };
      }
    });
    return safe;
  } catch {
    return {};
  }
}

export function DesktopIcons({
  folders,
  counts,
  folderCounts,
  layoutCommand,
  onOpenFinder,
  onOpenNotes,
  onMoveResource,
  onDesktopContextMenu,
  onFolderContextMenu,
  onSummarizeFolder,
}: DesktopIconsProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [positions, setPositions] = useState<Record<string, Position>>(readPositions);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    element: HTMLButtonElement;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const nextPositionRef = useRef<Position | null>(null);
  const frameRef = useRef(0);
  const suppressClickRef = useRef(false);

  // Give a second click, drag or menu gesture time to cancel before sharing a folder.
  const summaryTimer = useRef<number>();
  const cancelSummary = useCallback(() => {
    window.clearTimeout(summaryTimer.current);
    summaryTimer.current = undefined;
  }, []);
  useEffect(() => {
    window.addEventListener('pointerdown', cancelSummary, true);
    window.addEventListener('keydown', cancelSummary, true);
    window.addEventListener('blur', cancelSummary);
    return () => {
      cancelSummary();
      window.removeEventListener('pointerdown', cancelSummary, true);
      window.removeEventListener('keydown', cancelSummary, true);
      window.removeEventListener('blur', cancelSummary);
    };
  }, [cancelSummary]);

  const items: DesktopItem[] = useMemo(
    () => [
      {
        id: 'smart-all',
        label: 'All Saves',
        count: counts.all,
        icon: 'finder',
        open: () => onOpenFinder({ type: 'smart', id: 'all' }),
      },
      {
        id: 'smart-liked',
        label: 'Liked',
        count: counts.liked,
        icon: 'liked',
        open: () => onOpenFinder({ type: 'smart', id: 'liked' }),
      },
      {
        id: 'smart-recent',
        label: 'Recent',
        count: counts.recent,
        icon: 'recent',
        open: () => onOpenFinder({ type: 'smart', id: 'recent' }),
      },
      {
        id: 'smart-notes',
        label: 'Notes',
        count: counts.notes,
        icon: 'notes',
        open: onOpenNotes,
      },
      ...folders.map<DesktopItem>((folder) => ({
        id: `folder-${folder.id}`,
        label: folder.name,
        count: folderCounts[folder.id] ?? 0,
        folderColor: folder.color,
        open: () => onOpenFinder({ type: 'folder', id: folder.id }),
      })),
    ],
    [counts, folderCounts, folders, onOpenFinder, onOpenNotes],
  );

  const visibleItems = items;

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const measure = () => {
      setSize({ width: element.clientWidth, height: element.clientHeight });
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => {
    if (!layoutCommand) return;
    if (layoutCommand.kind === 'reset') {
      setPositions({});
      try {
        localStorage.removeItem(POSITION_KEY);
      } catch {
        // ignore
      }
      return;
    }
    if (layoutCommand.kind === 'sort') {
      const rows = Math.max(1, Math.floor((size.height - 4) / ITEM_HEIGHT));
      const sorted = [...visibleItems].sort((a, b) => a.label.localeCompare(b.label));
      const next: Record<string, Position> = {};
      sorted.forEach((item, index) => {
        const column = Math.floor(index / rows);
        const row = index % rows;
        next[item.id] = {
          x: Math.max(0, size.width - (column + 1) * COLUMN_STEP - 4),
          y: row * ITEM_HEIGHT,
        };
      });
      setPositions(next);
      try {
        localStorage.setItem(POSITION_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }, [layoutCommand, size.height, size.width, visibleItems]);

  const defaultPositions = useMemo(() => {
    const rows = Math.max(1, Math.floor((size.height - 4) / ITEM_HEIGHT));
    const next: Record<string, Position> = {};
    visibleItems.forEach((item, index) => {
      const column = Math.floor(index / rows);
      const row = index % rows;
      next[item.id] = {
        x: Math.max(0, size.width - (column + 1) * COLUMN_STEP - 4),
        y: row * ITEM_HEIGHT,
      };
    });
    return next;
  }, [size.height, size.width, visibleItems]);

  const positionFor = useCallback(
    (item: DesktopItem, index: number): Position => {
      const stored = positions[item.id];
      const fallback = defaultPositions[item.id] ?? { x: 0, y: index * ITEM_HEIGHT };
      const position = stored ?? fallback;
      return {
        x: clamp(position.x, 0, Math.max(0, size.width - ITEM_WIDTH)),
        y: clamp(position.y, 0, Math.max(0, size.height - ITEM_WIDTH)),
      };
    },
    [defaultPositions, positions, size.height, size.width],
  );

  const beginDrag = (
    event: React.PointerEvent<HTMLButtonElement>,
    item: DesktopItem,
    position: Position,
  ) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const element = event.currentTarget;
    dragRef.current = {
      id: item.id,
      element,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
      moved: false,
    };
    nextPositionRef.current = position;

    const move = (moveEvent: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = moveEvent.clientX - drag.startX;
      const dy = moveEvent.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        drag.element.style.zIndex = '30';
        drag.element.style.willChange = 'transform';
      }
      nextPositionRef.current = {
        x: clamp(drag.originX + dx, 0, Math.max(0, size.width - ITEM_WIDTH)),
        y: clamp(drag.originY + dy, 0, Math.max(0, size.height - ITEM_WIDTH)),
      };
      if (!frameRef.current) {
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = 0;
          const active = dragRef.current;
          const next = nextPositionRef.current;
          if (!active || !next) return;
          active.element.style.transform = `translate3d(${next.x - active.originX}px, ${
            next.y - active.originY
          }px, 0)`;
        });
      }
    };

    const finish = () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = 0;
      }
      const drag = dragRef.current;
      const next = nextPositionRef.current;
      dragRef.current = null;
      nextPositionRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      if (!drag) return;

      drag.element.style.transform = '';
      drag.element.style.zIndex = '';
      drag.element.style.willChange = '';

      if (drag.moved && next) {
        setPositions((current) => {
          const updated = { ...current, [drag.id]: next };
          try {
            localStorage.setItem(POSITION_KEY, JSON.stringify(updated));
          } catch {
            // Storage can be unavailable in private mode; keep the in-memory position.
          }
          return updated;
        });
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      } else {
        setSelected(drag.id);
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  return (
    <div
      ref={containerRef}
      aria-label="Desktop items"
      onClick={(event) => {
        if (event.target === event.currentTarget) setSelected(null);
      }}
      onContextMenu={(event) => {
        if (event.target === event.currentTarget) {
          onDesktopContextMenu(event);
        }
      }}
      className="absolute inset-x-3 bottom-[104px] top-[42px] z-[5] hidden md:block">
      {visibleItems.map((item, index) => {
        const active = selected === item.id;
        const position = positionFor(item, index);
        const folderMatch = item.id.startsWith('folder-')
          ? folders.find((f) => `folder-${f.id}` === item.id)
          : undefined;
        return (
          <button
            key={item.id}
            type="button"
            onPointerDown={(event) => beginDrag(event, item, position)}
            onClick={(event) => {
              cancelSummary();
              if (!folderMatch || suppressClickRef.current || event.detail > 1 ||
                  event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              summaryTimer.current = window.setTimeout(() => onSummarizeFolder(folderMatch), 450);
            }}
            onDoubleClick={() => {
              cancelSummary();
              if (!suppressClickRef.current) item.open();
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              event.stopPropagation();
              cancelSummary();
              setSelected(item.id);
              if (folderMatch) {
                onFolderContextMenu(folderMatch, event);
              } else {
                onDesktopContextMenu(event);
              }
            }}
            onDragOver={item.id.startsWith('folder-') ? (event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setDropTarget(item.id);
            } : undefined}
            onDragLeave={item.id.startsWith('folder-') ? (event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setDropTarget(null);
              }
            } : undefined}
            onDrop={item.id.startsWith('folder-') ? (event) => {
              event.preventDefault();
              setDropTarget(null);
              const resourceId = event.dataTransfer.getData('text/arcivo-resource') || event.dataTransfer.getData('text/plain');
              const folderId = item.id.slice('folder-'.length);
              if (resourceId) onMoveResource(resourceId, folderId);
            } : undefined}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                item.open();
              }
            }}
            title={item.id.startsWith('folder-')
              ? `Click to summarize with FRIDAY using Gemini. Double-click to open ${item.label}. Drag to move or drop a save here.`
              : `Double-click to open ${item.label}. Drag to move.`}
            style={{ left: position.x, top: position.y }}
            className={`group absolute flex w-[84px] flex-col items-center gap-1 rounded-xl px-1 py-1.5 outline-none transition-colors ${
              dropTarget === item.id ? 'bg-app-accent/25 ring-2 ring-app-accent/60' : active ? 'bg-app-panel/40' : 'hover:bg-app-panel/25'
            } focus-visible:ring-2 focus-visible:ring-app-accent/60`}>
            <span className="relative">
              {item.folderColor ? (
                <span
                  className="flex h-[46px] w-[46px] items-center justify-center rounded-[12px] border shadow-md transition-transform duration-200 group-hover:-translate-y-0.5"
                  style={{
                    backgroundColor: `${item.folderColor}2e`,
                    borderColor: `${item.folderColor}55`,
                  }}>
                  <FolderIcon
                    className="h-7 w-7 drop-shadow-sm"
                    style={{ color: item.folderColor, fill: `${item.folderColor}4d` }}
                    strokeWidth={1.6}
                  />
                </span>
              ) : (
                <AppIcon name={item.icon ?? 'finder'} size={46} className="drop-shadow-md motion-safe:transition-transform group-hover:-translate-y-0.5" />
              )}
              {item.count > 0 && (
                <span className="absolute -right-1.5 -top-1.5 rounded-full border border-app-panel/60 bg-app-panel/90 px-1 py-px text-[8px] font-bold tabular-nums text-app-text shadow-sm">
                  {item.count}
                </span>
              )}
            </span>
            <span
              className={`line-clamp-2 max-w-[78px] rounded px-1 text-center text-[10.5px] font-semibold leading-tight text-app-text drop-shadow-[0_1px_2px_rgba(255,255,255,0.65)] dark:drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] ${
                active ? 'bg-app-accent/20' : ''
              }`}>
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
