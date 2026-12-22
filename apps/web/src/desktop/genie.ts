import { useLayoutEffect, useRef, type RefObject } from 'react';

export const GENIE_MS = 480;

function ease(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

// Map the live window onto a trapezoid. The lower edge is drawn into the
// slot first, while the top lingers. Both edges meet the slot at t = 1.
export function genieFrame(w: number, h: number, x: number, y: number, size: number, t: number) {
  const foot = ease(t / 0.72);
  const head = ease((t - 0.16) / 0.84);
  const topScale = 1 - head * (1 - size / w);
  const bottomScale = 1 - foot * (1 - size / w);
  const left = (x - size / 2) * head;
  const top = (y - size * 0.36) * head;
  const bottomLeft = (x - size / 2) * foot;
  const bottom = h + (y + size * 0.36 - h) * foot;
  const ratio = topScale / bottomScale;
  const matrix = [
    topScale,
    0,
    0,
    0,
    (bottomLeft * ratio - left) / h,
    (bottom * ratio - top) / h,
    0,
    (ratio - 1) / h,
    0,
    0,
    1,
    0,
    left,
    top,
    0,
    1,
  ];
  const bend = w * (foot - head) * 0.44;
  const clip = `path("M0 0 H${w} C${w} ${h * 0.18} ${w - bend} ${h * 0.24} ${w} ${h} H0 C${bend} ${h * 0.24} 0 ${h * 0.18} 0 0 Z")`;
  return { matrix, clip, opacity: 1 - ease((t - 0.84) / 0.16) };
}

export function useGenie(
  ref: RefObject<HTMLElement>,
  id: string,
  minimized: boolean,
  hidden: boolean,
  reduced: boolean,
  overview = false,
) {
  const inOverview = useRef(false);
  const progress = useRef(minimized ? 1 : 0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const from = progress.current;
    const to = minimized ? 1 : 0;
    let frame = 0;
    const clear = () => {
      node.removeAttribute('data-genie');
      node.style.transform = '';
      node.style.clipPath = '';
      node.style.opacity = '';
    };
    const finish = () => {
      progress.current = to;
      node.style.visibility = minimized || hidden ? 'hidden' : '';
      node.inert = minimized || hidden;
      clear();
    };
    // The overview moves the outer frame. Keep the live content visible and
    // let selection return it to the desktop without a second dock animation.
    if (overview) {
      clear();
      inOverview.current = true;
      node.style.visibility = '';
      node.inert = true;
      return;
    }
    if (inOverview.current || from === to || hidden || reduced) {
      inOverview.current = false;
      finish();
      return;
    }
    node.style.visibility = '';
    node.inert = true;
    node.setAttribute('data-genie', '');
    const start = performance.now();
    const direction = minimized ? 1 : -1;
    function draw(now: number) {
      const slot = document.querySelector<HTMLElement>(`[data-window-slot="${id}"] button`);
      const t = from + (direction * Math.max(0, now - start)) / GENIE_MS;
      if (!slot || (direction > 0 ? t >= 1 : t <= 0)) {
        finish();
        return;
      }
      const target = slot.getBoundingClientRect();
      const el = node!;
      const { matrix, clip, opacity } = genieFrame(
        el.offsetWidth,
        el.offsetHeight,
        target.left + target.width / 2 - el.offsetLeft,
        target.top + target.height / 2 - el.offsetTop,
        target.width,
        t,
      );
      progress.current = t;
      el.style.transform = `matrix3d(${matrix.join(',')})`;
      el.style.clipPath = clip;
      el.style.opacity = String(opacity);
      frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => {
      cancelAnimationFrame(frame);
      clear();
    };
  }, [ref, id, minimized, hidden, reduced, overview]);
}
