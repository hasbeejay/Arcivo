import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppIcon, FolderGlyph, type IconName } from './AppIcon';
import type { WorkspaceFolder } from '../data/workspace';
import type { FinderLocation } from './types';

interface DesktopIconsProps {
  showWidgets: boolean;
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
const LAYOUT_KEY = 'arcivo.desktop-layout';
const ITEM_WIDTH = 84;
const ITEM_HEIGHT = 88;
const COLUMN_STEP = 92;

type LayoutMode = 'default' | 'sorted' | 'custom';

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

function readLayoutMode(): LayoutMode {
  if (typeof localStorage === 'undefined') return 'default';
  try {
    if (localStorage.getItem(LAYOUT_KEY) === 'sorted') return 'sorted';
  } catch {
    // Storage may be disabled.
  }
  return Object.keys(readPositions()).length > 0 ? 'custom' : 'default';
}

function persistPositions(positions: Record<string, Position>) {
  try {
    if (Object.keys(positions).length > 0) {
      localStorage.setItem(POSITION_KEY, JSON.stringify(positions));
    } else {
      localStorage.removeItem(POSITION_KEY);
    }
  } catch {
    // Storage can be unavailable in private mode; keep positions in memory.
  }
}

function persistSortedLayout(sorted: boolean) {
  try {
    if (sorted) localStorage.setItem(LAYOUT_KEY, 'sorted');
    else localStorage.removeItem(LAYOUT_KEY);
  } catch {
    // Storage may be disabled.
  }
}

function buildGridPositions(
  items: DesktopItem[],
  width: number,
  height: number,
  sortByName: boolean,
): Record<string, Position> {
  const ordered = sortByName
    ? [...items].sort(
        (a, b) =>
          a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }) ||
          a.id.localeCompare(b.id),
      )
    : items;
  const maxColumns = Math.max(1, Math.floor(Math.max(0, width - 4) / COLUMN_STEP));
  const naturalRows = Math.max(1, Math.floor(Math.max(0, height - 4) / ITEM_HEIGHT));
  const rows =
    ordered.length > naturalRows * maxColumns
      ? Math.ceil(ordered.length / maxColumns)
      : naturalRows;
  const rowStep =
    rows > naturalRows
      ? Math.max(0, (height - ITEM_HEIGHT - 4) / Math.max(1, rows - 1))
      : ITEM_HEIGHT;
  const next: Record<string, Position> = {};
  ordered.forEach((item, index) => {
    const column = Math.floor(index / rows);
    const row = index % rows;
    next[item.id] = {
      x: Math.max(0, width - (column + 1) * COLUMN_STEP - 4),
      y: Math.round(row * rowStep),
    };
  });
  return next;
}

export function DesktopIcons({
  showWidgets,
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
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(readLayoutMode);
  const [size, setSize] = useState({ width: 0, height: 0, inset: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handledLayoutSeqRef = useRef<number | null>(null);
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
      // Stored x coordinates are relative to the original 12px desktop margin.
      setSize({ width: element.clientWidth, height: element.clientHeight, inset: element.offsetLeft - 12 });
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
    if (!layoutCommand || handledLayoutSeqRef.current === layoutCommand.seq) return;
    handledLayoutSeqRef.current = layoutCommand.seq;
    setSelected(null);
    setPositions({});
    persistPositions({});
    if (layoutCommand.kind === 'reset') {
      setLayoutMode('default');
      persistSortedLayout(false);
      return;
    }
    setLayoutMode('sorted');
    persistSortedLayout(true);
  }, [layoutCommand]);

  useEffect(() => {
    if (layoutMode === 'custom') persistPositions(positions);
  }, [layoutMode, positions]);

  const defaultPositions = useMemo(
    () => buildGridPositions(visibleItems, size.width, size.height, false),
    [size.height, size.width, visibleItems],
  );

  const sortedPositions = useMemo(
    () =>
      layoutMode === 'sorted'
        ? buildGridPositions(visibleItems, size.width, size.height, true)
        : {},
    [layoutMode, size.height, size.width, visibleItems],
  );

  const positionFor = useCallback(
    (item: DesktopItem, index: number): Position => {
      const stored = layoutMode === 'custom' ? positions[item.id] : undefined;
      const layoutFallback =
        (layoutMode === 'sorted' ? sortedPositions[item.id] : defaultPositions[item.id]) ??
        defaultPositions[item.id];
      const position = stored && stored.x >= size.inset
        ? { x: stored.x - size.inset, y: stored.y }
        : layoutFallback ?? { x: 0, y: index * ITEM_HEIGHT };
      return {
        x: clamp(position.x, 0, Math.max(0, size.width - ITEM_WIDTH)),
        y: clamp(position.y, 0, Math.max(0, size.height - ITEM_HEIGHT)),
      };
    },
    [defaultPositions, layoutMode, positions, size.height, size.width, size.inset, sortedPositions],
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
        y: clamp(drag.originY + dy, 0, Math.max(0, size.height - ITEM_HEIGHT)),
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
        const materialized = layoutMode === 'sorted'
          ? Object.fromEntries(Object.entries(sortedPositions).map(([id, pos]) => [id, { ...pos, x: pos.x + size.inset }]))
          : null;
        setPositions((current) => ({
          ...(materialized ?? current),
          [drag.id]: { ...next, x: next.x + size.inset },
        }));
        if (layoutMode !== 'custom') {
          setLayoutMode('custom');
          persistSortedLayout(false);
        }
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
      style={showWidgets ? { left: 'calc(var(--widget-width) + 32px)' } : undefined}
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
                <FolderGlyph folderId={folderMatch?.id} color={item.folderColor} size={46} className="drop-shadow-md motion-safe:transition-transform group-hover:-translate-y-0.5" />
              ) : (
                <AppIcon name={item.icon ?? 'finder'} size={46} className="drop-shadow-md motion-safe:transition-transform group-hover:-translate-y-0.5" />
              )}
              {item.count > 0 && (
                <span className="absolute -right-1.5 -top-1.5 rounded-full border border-app-panel/60 bg-app-panel px-1 py-px text-[9px] font-bold tabular-nums text-app-text shadow-sm">
                  {item.count}
                </span>
              )}
            </span>
            <span className="line-clamp-2 max-w-[84px] px-1 text-center text-[11px] font-semibold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
