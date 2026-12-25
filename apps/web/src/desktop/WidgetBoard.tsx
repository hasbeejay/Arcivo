import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Check, GripHorizontal, Move, RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  widgetLabels,
  type DesktopPreferences,
  type WidgetName,
  type WidgetLayout,
} from '../hooks/useAppearance';
import { arrange, snap, span } from './widgetLayout';

interface Props {
  preferences: DesktopPreferences;
  update: (changes: Partial<DesktopPreferences>) => void;
  cards: Record<WidgetName, ReactNode>;
  edit: () => void;
}

export function WidgetBoard({ preferences, update, cards, edit }: Props) {
  const board = useRef<HTMLElement>(null);
  const [area, setArea] = useState({ width: 224, height: 450, cell: 106 });
  const [editing, setEditing] = useState(false);
  const [drag, setDrag] = useState<{ name: WidgetName; x: number; y: number; dx: number; dy: number }>();
  const suppressClick = useRef(false);
  const names = (Object.keys(widgetLabels) as WidgetName[]).filter((name) => preferences.widgets[name]);
  const gap = 12;
  const step = area.cell + gap;
  const grid = {
    columns: Math.max(2, Math.floor((area.width + gap) / step)),
    rows: Math.max(3, Math.floor((area.height + gap) / step)),
  };
  const layout = arrange(names, preferences.widgetLayout, grid);
  const at = (name: WidgetName) => layout[name]!;
  const moving = drag && Math.hypot(drag.dx, drag.dy) > 4 ? drag : undefined;
  const target =
    moving &&
    snap(
      moving.name,
      {
        x: at(moving.name).x + moving.dx / step,
        y: at(moving.name).y + moving.dy / step,
      },
      grid,
    );
  const preview = moving && target ? arrange(names, layout, grid, { name: moving.name, to: target }) : layout;

  useLayoutEffect(() => {
    const node = board.current!;
    const measure = () => {
      const width = node.clientWidth;
      const size = node.querySelector<HTMLElement>('.widget-measure')!.getBoundingClientRect().width;
      setArea({ width, height: node.clientHeight, cell: Math.floor((Math.min(width, size) - gap) / 2) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(node.querySelector<HTMLElement>('.widget-measure')!);
    return () => observer.disconnect();
  }, []);

  function save(next: WidgetLayout) {
    update({ widgetLayout: { ...preferences.widgetLayout, ...next } });
  }

  function start(event: PointerEvent<HTMLDivElement>, name: WidgetName) {
    suppressClick.current = false;
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      (event.target as Element).closest('input, a, button:not(.archive-widget,.widget-grip)')
    )
      return;
    if (event.pointerType === 'touch' && !editing && !(event.target as Element).closest('.widget-grip'))
      return;
    // Capture on the pressed control so a click without movement still activates it.
    (event.target as Element).setPointerCapture(event.pointerId);
    setDrag({ name, x: event.clientX, y: event.clientY, dx: 0, dy: 0 });
  }

  return (
    <aside
      ref={board}
      aria-label="Desktop widgets"
      className="desktop-widgets"
      data-editing={editing}
      data-moving={!!moving}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setDrag(undefined);
          setEditing(false);
        }
      }}
      onClickCapture={(event) => {
        if (suppressClick.current && event.detail) {
          event.preventDefault();
          event.stopPropagation();
          suppressClick.current = false;
        }
      }}
    >
      <span className="widget-measure" />
      {editing && (
        <button
          aria-label="Finish arranging widgets"
          className="widget-shade"
          onClick={() => setEditing(false)}
        />
      )}
      {target && moving && (
        <div
          className="widget-target"
          style={{
            left: target.x * step,
            top: target.y * step,
            width: span(moving.name) * step - gap,
            height: area.cell,
          }}
        />
      )}
      {names.map((name) => {
        const active = moving?.name === name;
        const pos = active ? at(name) : preview[name]!;
        const width = span(name) * step - gap;
        const left = active
          ? Math.max(0, Math.min(area.width - width, pos.x * step + moving!.dx))
          : pos.x * step;
        const top = active
          ? Math.max(0, Math.min((grid.rows - 1) * step, pos.y * step + moving!.dy))
          : pos.y * step;
        return (
          <div
            key={name}
            className="widget-slot"
            data-widget={name}
            data-dragging={active}
            style={{ width, height: area.cell, transform: `translate3d(${left}px,${top}px,0)` }}
            onPointerDown={(event) => start(event, name)}
            onPointerMove={(event) => {
              if (drag?.name !== name || !event.isPrimary) return;
              setDrag({ ...drag, dx: event.clientX - drag.x, dy: event.clientY - drag.y });
            }}
            onPointerCancel={() => setDrag(undefined)}
            onPointerUp={() => {
              if (moving) {
                save(preview);
                suppressClick.current = true;
                window.setTimeout(() => {
                  suppressClick.current = false;
                }, 0);
              }
              setDrag(undefined);
            }}
          >
            {cards[name]}
            <button
              type="button"
              className="widget-grip"
              aria-label={'Move ' + widgetLabels[name]}
              title="Drag or use arrow keys to move"
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
                event.preventDefault();
                event.stopPropagation();
                const x = pos.x + Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
                const y = pos.y + Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
                save(arrange(names, layout, grid, { name, to: { x, y } }));
              }}
            >
              <GripHorizontal size={16} />
            </button>
          </div>
        );
      })}
      <div className="widget-actions">
        <button className="widget-edit" onClick={() => setEditing(!editing)}>
          {editing ? <Check size={13} /> : <Move size={13} />}
          {editing ? 'Done' : 'Arrange'}
        </button>
        {editing ? (
          <button className="widget-edit" onClick={() => update({ widgetLayout: {} })}>
            <RotateCcw size={13} />
            Reset
          </button>
        ) : (
          <button className="widget-edit" onClick={edit}>
            <SlidersHorizontal size={12} />
            Edit widgets
          </button>
        )}
      </div>
    </aside>
  );
}
