import type { WidgetLayout, WidgetName } from '../hooks/useAppearance';

type Point = { x: number; y: number };
export type Grid = { columns: number; rows: number };
export const span = (name: WidgetName) => (name === 'clock' || name === 'calendar' ? 1 : 2);
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(n)));

export function snap(name: WidgetName, point: Point, grid: Grid): Point {
  return { x: clamp(point.x, grid.columns - span(name)), y: clamp(point.y, grid.rows - 1) };
}

// Keep unaffected cards in place. Displaced cards prefer the vacated cells.
export function arrange(
  names: WidgetName[],
  layout: WidgetLayout,
  grid: Grid,
  move?: { name: WidgetName; to: Point },
) {
  const placed: WidgetLayout = {};
  const occupied = new Set<number>();
  const cell = (p: Point) => p.y * grid.columns + p.x;
  function fits(name: WidgetName, p: Point) {
    return !occupied.has(cell(p)) && (span(name) === 1 || !occupied.has(cell(p) + 1));
  }
  function put(name: WidgetName, p: Point) {
    placed[name] = p;
    occupied.add(cell(p));
    if (span(name) === 2) occupied.add(cell(p) + 1);
  }
  if (move) put(move.name, snap(move.name, move.to, grid));
  for (const name of names) {
    if (placed[name] || !layout[name]) continue;
    const point = snap(name, layout[name], grid);
    if (fits(name, point)) put(name, point);
  }
  for (const name of names) {
    if (placed[name]) continue;
    const origin = move && layout[move.name];
    const options: Point[] = [];
    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x <= grid.columns - span(name); x++) {
        if (fits(name, { x, y })) options.push({ x, y });
      }
    }
    const distance = ({ x, y }: Point) =>
      origin
        ? Math.abs(x - origin.x) + 2 * Math.abs(y - origin.y)
        : Math.floor(x / 2) * grid.rows * 2 + y * 2 + x;
    options.sort((a, b) => distance(a) - distance(b));
    // A fragmented two-column screen may have no adjacent free cells.
    if (!options.length) return arrange(names, {}, grid);
    put(name, options[0]);
  }
  return placed;
}
