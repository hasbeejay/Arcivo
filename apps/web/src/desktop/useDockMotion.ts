import { useLayoutEffect, useRef, type RefObject } from 'react';

// Pack scaled icons edge to edge around the dock center. All coordinates are
// relative to the untransformed slots, never measured from moving buttons.
export function useDockMotion(ref: RefObject<HTMLDivElement>, layout: string, compact: boolean, magnify: boolean) {
  const lastPositions = useRef(new WeakMap<HTMLElement, number>());
  const lastPointer = useRef<number | null>(null);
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
    let pointer = lastPointer.current;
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
        const target = 1 + (strength * (1 + Math.cos(Math.PI * d))) / 2;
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
        lastPositions.current.set(item, positions[i]);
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
      pointer = lastPointer.current;
      last = 0;
      const box = dock!.getBoundingClientRect();
      size = items[0]?.offsetWidth || 1;
      centers = items.map((item) => box.left + item.offsetLeft + size / 2);
      positions = [...centers];
      scales = items.map((item) => Number(item.style.getPropertyValue('--zoom')) || 1);
      const crowded =
        items.length * size +
          (items.length - 1) * (compact ? 4 : 8) +
          (compact ? 16 : 24) +
          (divider ? (compact ? 5 : 9) : 0) >
        box.width + 1;
      dock!.style.overflow = crowded ? 'auto hidden' : 'visible';
      if (crowded) {
        const newest = items.find(
          (item) =>
            item.dataset.windowSlot &&
            !item.querySelector('button:disabled') &&
            item.offsetLeft + size > dock!.clientWidth + dock!.scrollLeft,
        );
        if (newest) dock!.scrollLeft = newest.offsetLeft;
      }
      strength =
        !magnify || reduced.matches || crowded
          ? 0
          : Math.max(0, Math.min(0.65, (window.innerWidth - box.width - 32) / (3 * size)));
      if (!strength) {
        pointer = lastPointer.current = null;
        scales.fill(1);
      }
      paint(0);
    }
    function move(event: PointerEvent) {
      if (!strength || event.pointerType === 'touch') return;
      pointer = lastPointer.current = event.clientX;
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function leave() {
      pointer = lastPointer.current = null;
      if (!frame) frame = requestAnimationFrame(paint);
    }
    const previous = items.map((item) => lastPositions.current.get(item));
    reset();
    const animations: Animation[] = [];
    if (!reduced.matches && dock.style.overflow === 'visible') {
      items.forEach((item, i) => {
        const before = previous[i];
        if (before === undefined || !item.animate || before === positions[i]) return;
        // The independent translate property leaves magnification uninterrupted.
        animations.push(
          item.animate([{ translate: `${before - positions[i]}px` }, { translate: '0px' }], {
            duration: 215,
            easing: 'cubic-bezier(.2,.75,.25,1)',
          }),
        );
      });
    }
    dock.addEventListener('pointermove', move);
    dock.addEventListener('pointerleave', leave);
    dock.addEventListener('pointercancel', leave);
    window.addEventListener('blur', leave);
    window.addEventListener('resize', reset);
    reduced.addEventListener('change', reset);
    return () => {
      cancelAnimationFrame(frame);
      animations.forEach((animation) => animation.cancel());
      dock.removeEventListener('pointermove', move);
      dock.removeEventListener('pointerleave', leave);
      dock.removeEventListener('pointercancel', leave);
      window.removeEventListener('blur', leave);
      window.removeEventListener('resize', reset);
      reduced.removeEventListener('change', reset);
    };
  }, [ref, layout, compact, magnify]);
}
