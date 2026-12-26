import { createContext, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LayoutGrid, X } from 'lucide-react';
import { AppIcon } from './AppIcon';
import { appNames, type DesktopWindowState } from './types';
import './overview.css';

export interface Tile {
  left: number;
  top: number;
  width: number;
  height: number;
  scale: number;
  columns: number;
}

// Choose the grid that gives the smallest preview the most room.
export function arrangeWindows(windows: DesktopWindowState[], width: number, height: number): Tile[] {
  if (!windows.length) return [];
  const gutter = width < 650 ? 14 : 32;
  const gap = width < 650 ? 14 : 30;
  const header = 72;
  const available = height - header - 24;
  let best = -1,
    columns = 1;
  const size = (cols: number) => ({
    w: (width - gutter * 2 + gap) / cols - gap,
    h: available / Math.ceil(windows.length / cols) - 50,
  });
  const maxWidth = Math.max(...windows.map((item) => item.bounds.width));
  const maxHeight = Math.max(...windows.map((item) => item.bounds.height));
  for (let c = 1; c <= windows.length; c++) {
    const { w, h } = size(c);
    const score = Math.min(w / maxWidth, h / maxHeight);
    if (score > best) {
      columns = c;
      best = score;
    }
  }
  const { w, h } = size(columns);
  return windows.map(({ bounds: b }, i) => {
    const row = Math.floor(i / columns);
    const count = Math.min(columns, windows.length - row * columns);
    const scale = Math.max(0.01, Math.min(w / b.width, h / b.height, windows.length === 1 ? 0.78 : 1));
    const x = (width - count * (w + gap) + gap) / 2 + (i % columns) * (w + gap);
    return {
      left: x + (w - b.width * scale) / 2,
      top: header + row * (h + 50) + (h - b.height * scale) / 2,
      width: b.width * scale,
      height: b.height * scale,
      scale,
      columns,
    };
  });
}

function useOverview(blocked: boolean) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (blocked) {
      setOpen(false);
      return;
    }
    let start: { x: number; y: number; time: number } | undefined;
    let locked = false;
    let wheel = 0,
      last = 0;
    const center = (touches: TouchList) =>
      Array.from(touches).reduce((p, t) => ({ x: p.x + t.clientX / 3, y: p.y + t.clientY / 3 }), {
        x: 0,
        y: 0,
      });
    const begin = (e: TouchEvent) => {
      if (e.touches.length > 3) locked = true;
      if (locked || e.touches.length !== 3 || document.querySelector('.desktop-window-busy')) return;
      if (e.cancelable) e.preventDefault();
      start = { ...center(e.touches), time: e.timeStamp };
      window.addEventListener('touchmove', move, opts);
    };
    const move = (e: TouchEvent) => {
      if (!start || e.touches.length !== 3 || locked) return;
      if (e.cancelable) e.preventDefault();
      const point = center(e.touches);
      const dy = point.y - start.y;
      if (
        e.timeStamp - start.time > 900 ||
        Math.abs(dy) < 34 ||
        Math.abs(dy) < Math.abs(point.x - start.x) * 1.5
      )
        return;
      locked = true;
      setOpen(dy < 0);
    };
    const end = (e: TouchEvent) => {
      window.removeEventListener('touchmove', move, true);
      start = undefined;
      if (!e.touches.length) locked = false;
    };
    // A trackpad wheel event has no finger count. Never hijack ordinary scrolling.
    const scroll = (e: WheelEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      if (e.cancelable) e.preventDefault();
      if (e.timeStamp - last > 180 || wheel * e.deltaY < 0) wheel = 0;
      last = e.timeStamp;
      wheel += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      if (Math.abs(wheel) >= 32) setOpen(wheel < 0);
    };
    // Only block native wheel scrolling while the modifier is held.
    const releaseWheel = () => {
      wheel = 0;
      window.removeEventListener('wheel', scroll, true);
    };
    const releaseKey = (e: KeyboardEvent) => {
      if (!e.altKey) releaseWheel();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Alt') window.addEventListener('wheel', scroll, opts);
      const up = e.ctrlKey && e.key === 'ArrowUp';
      const down = e.ctrlKey && e.key === 'ArrowDown';
      if (e.key !== 'F3' && !up && !down) return;
      if (
        e.key !== 'F3' &&
        e.target instanceof Element &&
        e.target.closest('input,textarea,[contenteditable=true]')
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) setOpen((v) => (down ? false : !v));
    };
    const opts = { capture: true, passive: false };
    window.addEventListener('touchstart', begin, opts);
    window.addEventListener('touchend', end, true);
    window.addEventListener('touchcancel', end, true);
    window.addEventListener('keyup', releaseKey, true);
    window.addEventListener('blur', releaseWheel);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('touchstart', begin, true);
      window.removeEventListener('touchmove', move, true);
      window.removeEventListener('touchend', end, true);
      window.removeEventListener('touchcancel', end, true);
      releaseWheel();
      window.removeEventListener('keyup', releaseKey, true);
      window.removeEventListener('blur', releaseWheel);
      window.removeEventListener('keydown', key, true);
    };
  }, [blocked]);
  return { open: open && !blocked, setOpen };
}

export const OverviewTiles = createContext<Map<string, Tile> | null>(null);
export const SetOverview = createContext<(open: boolean) => void>(() => {});

// Keep the desktop subtree stable on a gesture. Only window frames read the grid.
export function OverviewStage({
  windows,
  active,
  blocked,
  restore,
  children,
}: {
  windows: DesktopWindowState[];
  active: string | null;
  blocked: boolean;
  restore: (id: string) => void;
  children: ReactNode;
}) {
  const { open, setOpen } = useOverview(blocked);
  const desktopPress = useRef<{ target: EventTarget; x: number; y: number } | null>(null);
  const tiles = open ? arrangeWindows(windows, window.innerWidth, window.innerHeight) : [];
  const positions = open ? new Map(windows.map((item, i) => [item.id, tiles[i]])) : null;
  return (
    <SetOverview.Provider value={setOpen}>
      <OverviewTiles.Provider value={positions}>
        <div
          data-overview={open || undefined}
          onPointerDownCapture={(event) => {
            desktopPress.current = null;
            if (open || blocked || event.button !== 0 || event.ctrlKey || !event.isPrimary) return;
            const target = event.target;
            if (target !== event.currentTarget && !(target instanceof HTMLElement && target.hasAttribute('data-desktop-surface'))) return;
            // Outside presses dismiss menus before the click event fires.
            if (event.currentTarget.querySelector('[role="menu"]')) return;
            desktopPress.current = { target, x: event.clientX, y: event.clientY };
          }}
          onPointerCancelCapture={() => { desktopPress.current = null; }}
          onClick={(event) => {
            const press = desktopPress.current;
            desktopPress.current = null;
            if (blocked || open || !press || press.target !== event.target || event.defaultPrevented) return;
            if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < 6) setOpen(true);
          }}
          className="overview-stage relative h-screen w-screen select-none overflow-hidden bg-app-bg text-app-text"
        >
          {children}
          <div className="overview-shade" aria-hidden="true" />
          {open && (
            <WindowOverview
              windows={windows}
              tiles={tiles}
              active={active}
              close={() => setOpen(false)}
              choose={(id) => {
                setOpen(false);
                if (id !== active) restore(id);
              }}
            />
          )}
        </div>
      </OverviewTiles.Provider>
    </SetOverview.Provider>
  );
}

function WindowOverview({
  windows,
  tiles,
  active,
  choose,
  close,
}: {
  windows: DesktopWindowState[];
  tiles: Tile[];
  active: string | null;
  choose: (id: string) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    (
      el.querySelector<HTMLElement>('[aria-current=true]') ??
      el.querySelector<HTMLElement>('.overview-target')
    )?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Window overview"
      className="window-overview"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          close();
          return;
        }
        const columns = tiles[0]?.columns ?? 1;
        const steps: Record<string, number> = {
          ArrowLeft: -1,
          ArrowRight: 1,
          ArrowDown: columns,
          ArrowUp: -columns,
        };
        if (!steps[e.key] || !windows.length) return;
        e.preventDefault();
        const buttons = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>('.overview-target'),
        );
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[Math.min(buttons.length - 1, Math.max(0, index + steps[e.key]))]?.focus();
      }}
    >
      <div className="overview-title">
        <LayoutGrid size={16} /> All windows <span>{windows.length}</span>
        <button aria-label="Exit overview" onClick={close}>
          <X size={15} />
        </button>
      </div>
      {!windows.length && <p className="overview-empty">No open windows</p>}
      {windows.map((item, i) => {
        const { left, top, width, height } = tiles[i];
        return (
          <button
            key={item.id}
            className="overview-target"
            style={{ left, top, width, height }}
            aria-current={item.id === active}
            onClick={() => choose(item.id)}
            aria-label={
              'Show ' + appNames[item.app] + ' · ' + item.title + (item.minimized ? ' (minimized)' : '')
            }
          >
            <span className="overview-caption">
              <AppIcon name={item.app} size={22} />
              <span className="truncate">{item.title}</span>
              {item.minimized && <small>Minimized</small>}
            </span>
          </button>
        );
      })}
    </dialog>
  );
}
