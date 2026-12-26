import { useEffect, useRef, useState } from 'react';
import {
  animate,
  useMotionValue,
  useReducedMotion,
  motion,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AppIcon, type IconName } from '../desktop/AppIcon';
import { spotlightShortcutLabel } from '../desktop/shortcuts';

const features: [IconName, string, string, string][] = [
  [
    'finder',
    'Desktop',
    'Your own desktop',
    'Open a reading list beside your notes. Move the windows around and keep your favorite folders within reach.',
  ],
  [
    'new-save',
    'New Save',
    'From tab to archive',
    'Found a recipe halfway through a video? Save the tab with the Chrome extension and come back when you’re ready to cook.',
  ],
  [
    'notes',
    'Notes',
    'Remember the why',
    'Write a note alongside an article. When you return, the question it sparked is right there with the source.',
  ],
  [
    'watchlist',
    'Watchlist',
    'Plan movie night',
    'Keep films and series in your watchlist, then mark what you’re watching and what you’ve finished.',
  ],
  [
    'friday',
    'FRIDAY',
    'Ask your archive',
    'With AI enabled, ask FRIDAY to compare ideas from a collection or turn a long note into a short outline.',
  ],
  [
    'finder',
    'Collections',
    'Mix your media',
    'Plan a trip with a playlist, a hiking guide and a few travel videos. Keep them together in one collection.',
  ],
  [
    'liked',
    'Liked',
    'Keep favorites close',
    'Give a heart to a tutorial you use every week. Open Liked to find it again, wherever you filed it.',
  ],
  [
    'spotlight',
    'Spotlight',
    'Search by memory',
    `Forgot the trail name? Press ${spotlightShortcutLabel} and search for “sunrise” across your saved links and notes.`,
  ],
  [
    'recent',
    'Recent',
    'Pick up where you left off',
    'Revisit your latest saves in order, from the song you found this morning to last night’s research papers.',
  ],
  [
    'finder',
    'Smart collections',
    'Let the list grow',
    'Set rules for a collection, like videos tagged “photography.” New saves that match appear there automatically.',
  ],
  [
    'notes',
    'Knowledge graph',
    'Follow an idea',
    'See which notes, tags and saved links connect. Follow a shared tag to rediscover a related source.',
  ],
  [
    'settings',
    'Widgets',
    'Glance at your day',
    'Arrange the clock, calendar and weather around your desktop. Move them when you need more room.',
  ],
  [
    'finder',
    'Recycle Bin',
    'Bring a save back',
    'Deleted a link by mistake? Find it in the Recycle Bin and restore it to your archive.',
  ],
  [
    'settings',
    'Appearance',
    'Make it feel like home',
    'Choose a wallpaper, customize folder icons and tune the dock to suit the way you work.',
  ],
];

const count = features.length;
const wrap = (n: number) => ((n % count) + count) % count;
// Use the nearest copy of each card so either direction loops without duplicating DOM nodes.
const offset = (n: number) => wrap(n + count / 2) - count / 2;

function FeatureWindow({
  position,
  index,
  active,
}: {
  position: MotionValue<number>;
  index: number;
  active: boolean;
}) {
  const [icon, app, title, description] = features[index];
  const distance = useTransform(position, (p) => offset(index - p));
  const depth = useTransform(distance, (d) => Math.abs(d));
  const x = useTransform(
    distance,
    [-3, -2, -1, 0, 1, 2, 3],
    ['-114%', '-99%', '-68%', '0%', '68%', '99%', '114%'],
  );
  const scale = useTransform(depth, [0, 1, 2, 3], [1, 0.88, 0.78, 0.7]);
  const opacity = useTransform(depth, [2, 3], [1, 0]);
  const zIndex = useTransform(depth, (d) => Math.round(100 - d * 20));
  return (
    <motion.article data-index={index} aria-hidden={!active} style={{ x, scale, opacity, zIndex }}>
      <div className="feature-bar">
        <AppIcon name={icon} size={26} />
        {app}
        <i />
      </div>
      <div className="feature-art">
        <AppIcon name={icon} size={104} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
    </motion.article>
  );
}

export function FeatureCards() {
  const row = useRef<HTMLDivElement>(null);
  const position = useMotionValue(0);
  const [selected, setSelected] = useState(0);
  const reduced = useReducedMotion();
  const drag = useRef<{ id: number; start: number; position: number; index: number } | null>(null);

  function settle(target: number) {
    setSelected(wrap(target));
    if (reduced) position.jump(target);
    else animate(position, target, { type: 'spring', stiffness: 290, damping: 32 });
  }
  function move(by: number) {
    settle(selected + Math.round((position.get() - selected) / count) * count + by);
  }

  useEffect(() => {
    const el = row.current!;
    let timer: number;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || drag.current) return;
      const delta = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (!delta || (!e.shiftKey && Math.abs(delta) < Math.abs(e.deltaY))) return;
      e.preventDefault();
      position.stop();
      position.set(
        position.get() + (delta * (e.deltaMode === 1 ? 16 : 1)) / Math.min(300, el.clientWidth * 0.65),
      );
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!drag.current) settle(Math.round(position.get()));
      }, 110);
    }
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      clearTimeout(timer);
      el.removeEventListener('wheel', wheel);
    };
  }, [position, reduced]);

  return (
    <section className="feature-section" id="features" aria-labelledby="cards-title">
      <div className="feature-heading">
        <h2 id="cards-title">
          Inside <em>Arcivo.</em>
        </h2>
        <div>
          <button aria-label="Previous feature" onClick={() => move(-1)}>
            <ArrowLeft size={20} />
          </button>
          <button aria-label="Next feature" onClick={() => move(1)}>
            <ArrowRight size={20} />
          </button>
        </div>
      </div>
      <div
        className="feature-row"
        ref={row}
        role="group"
        aria-label="Arcivo features"
        aria-roledescription="carousel"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            move(e.key === 'ArrowLeft' ? -1 : 1);
          }
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          const card = (e.target as Element).closest('article');
          if (!card) return;
          position.stop();
          drag.current = {
            id: e.pointerId,
            start: e.clientX,
            position: position.get(),
            index: Number(card.dataset.index),
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          position.set(
            d.position + (d.start - e.clientX) / Math.min(290, e.currentTarget.clientWidth * 0.62),
          );
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          drag.current = null;
          const dx = d.start - e.clientX;
          const p = position.get();
          if (Math.abs(dx) < 6) settle(Math.round(p + offset(d.index - p)));
          else if (Math.abs(dx) > 32 && Math.round(p) === Math.round(d.position))
            settle(Math.round(d.position) + Math.sign(dx));
          else settle(Math.round(p));
        }}
        onLostPointerCapture={() => {
          if (drag.current) {
            drag.current = null;
            settle(Math.round(position.get()));
          }
        }}
      >
        {features.map(([, app], i) => (
          <FeatureWindow key={app} index={i} position={position} active={selected === i} />
        ))}
      </div>
      <div className="deck-position" aria-live="polite">
        <span className="sr-only">{features[selected][2]}</span>
        {String(selected + 1).padStart(2, '0')} <span aria-hidden="true">/</span> {count}
      </div>
    </section>
  );
}
