import { useLayoutEffect, type RefObject } from 'react';

// Pack scaled icons edge to edge around the dock center. All coordinates are
// relative to the untransformed slots, never measured from moving buttons.
export function useDockMotion(ref: RefObject<HTMLDivElement>, layout: string, compact: boolean) {
  useLayoutEffect(() => {
    const dock = ref.current;
    if (!dock) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const items = Array.from(dock.querySelectorAll<HTMLElement>('[data-dock-item]'));
    const plate = dock.querySelector<HTMLElement>('[data-plate]')!;
    const divider = dock.querySelector<HTMLElement>('[data-divider]');
    let centers: number[] = [];
    let scales = items.map(() => 1);
    let positions: number[] = [];
    let size = 0;
    let strength = 0;
    let pointer: number | null = null;
    let frame = 0;
    let last = 0;

    function paint(time: number) {
      frame = 0;
      const dt = last ? Math.min(48, time - last) : 16;
      last = time;
      const blend = 1 - Math.exp(-dt / (pointer === null ? 65 : 40));
      let moving = false;
      scales = scales.map((scale, i) => {
        const d = pointer === null ? 1 : Math.min(1, Math.abs(pointer - positions[i]) / (size * 2.55));
        const target = 1 + strength * (1 + Math.cos(Math.PI * d)) / 2;
        if (Math.abs(target - scale) < 0.0005) return target;
        moving = true;
        return scale + blend * (target - scale);
      });

      const extra = scales.reduce((sum, scale) => sum + (scale - 1) * size, 0);
      let offset = -extra / 2;
      items.forEach((item, i) => {
        const growth = (scales[i] - 1) * size;
        const shift = offset + growth / 2;
        positions[i] = centers[i] + shift;
        item.style.transform = `translate3d(${shift}px,0,0)`;
        item.style.setProperty('--zoom', String(scales[i]));
        if (divider && item.nextElementSibling === divider) {
          divider.style.transform = `translateX(${offset + growth}px)`;
        }
        offset += growth;
      });
      plate.style.insetInline = `${-extra / 2}px`;
      if (moving) frame = requestAnimationFrame(paint);
      else last = 0;
    }

    function reset() {
      cancelAnimationFrame(frame);
      pointer = null;
      last = 0;
      const box = dock!.getBoundingClientRect();
      size = items[0]?.offsetWidth || 1;
      centers = items.map(item => box.left + item.offsetLeft + size / 2);
      positions = [...centers];
      scales = items.map(() => 1);
      const crowded = items.length * size + (items.length - 1) * (compact ? 4 : 8) +
        (compact ? 16 : 24) + (divider ? (compact ? 5 : 9) : 0) > box.width + 1;
      dock!.style.overflow = crowded ? 'auto hidden' : 'visible';
      if (crowded) {
        const newest = items.find(item => item.dataset.windowSlot && !item.querySelector('button:disabled') &&
          item.offsetLeft + size > dock!.clientWidth + dock!.scrollLeft);
        if (newest) dock!.scrollLeft = newest.offsetLeft;
      }
      strength = compact || reduced.matches || crowded
        ? 0 : Math.max(0, Math.min(0.65, (window.innerWidth - box.width - 32) / (3 * size)));
      paint(0);
    }
    function move(event: PointerEvent) {
      if (!strength || event.pointerType === 'touch') return;
      pointer = event.clientX;
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function leave() {
      pointer = null;
      if (!frame) frame = requestAnimationFrame(paint);
    }
    reset();
    dock.addEventListener('pointermove', move);
    dock.addEventListener('pointerleave', leave);
    dock.addEventListener('pointercancel', leave);
    window.addEventListener('blur', leave);
    window.addEventListener('resize', reset);
    reduced.addEventListener('change', reset);
    return () => {
      cancelAnimationFrame(frame);
      dock.removeEventListener('pointermove', move);
      dock.removeEventListener('pointerleave', leave);
      dock.removeEventListener('pointercancel', leave);
      window.removeEventListener('blur', leave);
      window.removeEventListener('resize', reset);
      reduced.removeEventListener('change', reset);
    };
  }, [ref, layout, compact]);
}
