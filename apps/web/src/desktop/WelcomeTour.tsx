import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Folder,
  Link2,
  MousePointerClick,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Tag,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AppIcon, type IconName } from './AppIcon';
import { ArcivoLogo } from '../components/ArcivoLogo';

interface WelcomeTourProps {
  name?: string;
  onDone: () => void;
}

interface TourStep {
  eyebrow: string;
  title: string;
  body: string;
  icon?: LucideIcon;
  appIcon?: IconName;
  orb: string;
  halo: string;
  chips: { icon: LucideIcon; label: string }[];
}

const steps: TourStep[] = [
  {
    eyebrow: 'Your new archive',
    title: 'Welcome to Arcivo',
    body: 'This is your personal internet archive — a calm home for the pages, ideas, and rabbit holes you want to keep.',
    orb: 'from-brand-berry-500 via-brand-coral-400 to-amber-300',
    halo: 'bg-brand-berry-500/20',
    chips: [
      { icon: Check, label: 'Private workspace' },
      { icon: Check, label: 'Synced across devices' },
    ],
  },
  {
    eyebrow: 'Capture',
    title: 'Save anything in one click',
    body: 'Archive articles, videos, papers, and ideas straight from the web, or use the Arcivo Chrome extension to capture the page you are reading.',
    icon: MousePointerClick,
    orb: 'from-amber-400 via-orange-400 to-brand-coral-400',
    halo: 'bg-amber-400/20',
    chips: [
      { icon: Link2, label: 'Paste a link' },
      { icon: StickyNote, label: 'Add a quick note' },
      { icon: Sparkles, label: 'Auto-fetched details' },
    ],
  },
  {
    eyebrow: 'Organize',
    title: 'Keep it your way',
    body: 'Sort saves into folders, tag the details, star the ones you love, and group related finds into collections.',
    icon: Folder,
    orb: 'from-brand-sage-400 via-emerald-400 to-teal-400',
    halo: 'bg-brand-sage-400/20',
    chips: [
      { icon: Folder, label: 'Folders' },
      { icon: Tag, label: 'Tags' },
      { icon: Star, label: 'Favorites' },
    ],
  },
  {
    eyebrow: 'Search',
    title: 'Find anything, fast',
    body: 'Use Spotlight to search saves, folders, notes, collections, and actions in one place — no digging through folders required.',
    icon: Search,
    orb: 'from-indigo-500 via-violet-500 to-fuchsia-500',
    halo: 'bg-indigo-500/20',
    chips: [
      { icon: Search, label: 'Spotlight search' },
      { icon: Link2, label: 'Search notes & saves' },
      { icon: Star, label: 'Favorites fast' },
    ],
  },
  {
    eyebrow: 'Notes',
    title: 'A notebook built into your archive',
    body: 'Open Notes from the Dock to jot quick thoughts, drafts, and longer write-ups. Link a note to a save so the context stays right beside the thing you archived.',
    icon: StickyNote,
    appIcon: 'notes',
    orb: 'from-amber-300 via-yellow-400 to-orange-400',
    halo: 'bg-amber-400/25',
    chips: [
      { icon: StickyNote, label: 'Quick notes' },
      { icon: Link2, label: 'Link to saves' },
      { icon: Search, label: 'Searchable' },
    ],
  },
  {
    eyebrow: 'FRIDAY AI',
    title: 'Meet FRIDAY, your archive assistant',
    body: 'Ask FRIDAY to summarize a save, explain a folder, or answer questions across your notes. Open FRIDAY from the Dock, or choose “Open with FRIDAY” on any save, folder, collection, or note.',
    icon: Sparkles,
    appIcon: 'friday',
    orb: 'from-indigo-500 via-violet-500 to-fuchsia-500',
    halo: 'bg-violet-500/25',
    chips: [
      { icon: Sparkles, label: 'Summarize' },
      { icon: Search, label: 'Ask questions' },
      { icon: StickyNote, label: 'Understands notes' },
    ],
  },
];

export function WelcomeTour({ name, onDone }: WelcomeTourProps) {
  const [index, setIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const firstName = name?.trim().split(/\s+/)[0];

  const next = () => {
    if (isLast) onDone();
    else setIndex((current) => Math.min(steps.length - 1, current + 1));
  };
  const back = () => setIndex((current) => Math.max(0, current - 1));

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    primaryRef.current?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onDone();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (index < steps.length - 1) setIndex(index + 1);
        else onDone();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setIndex((current) => Math.max(0, current - 1));
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKey, true);
    return () => {
      window.removeEventListener('keydown', handleKey, true);
      previous?.focus?.();
    };
  }, [index, onDone]);

  const Icon = step.icon ?? Check;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="pointer-events-auto absolute inset-0 z-[200] flex items-center justify-center bg-app-ink/55 p-4 backdrop-blur-md">
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-tour-title"
        initial={{ scale: 0.94, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="relative w-[min(540px,calc(100vw-32px))] overflow-hidden rounded-3xl border border-app-border/15 bg-app-panel text-app-text shadow-2xl">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-app-accent/10 via-app-accent/5 to-transparent" />

        <div className="relative flex items-center justify-between px-5 pt-5">
          <div className="flex items-center gap-2.5">
            <ArcivoLogo size={28} />
            <div className="leading-tight">
              <p className="text-[11px] font-bold tracking-tight text-app-text">Arcivo</p>
              <p className="text-[9.5px] font-medium text-app-subtle">Quick tour</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-app-border/10 bg-app-card/60 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-app-muted">
              {index + 1} of {steps.length}
            </span>
            <button
              type="button"
              onClick={onDone}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-app-muted transition-colors hover:bg-app-hover/10 hover:text-app-text">
              Skip
            </button>
          </div>
        </div>

        <div className="relative px-6 pb-5 pt-5">
          <div className="relative mx-auto flex h-44 w-full max-w-[380px] items-center justify-center">
            <div
              aria-hidden="true"
              className={`absolute h-36 w-36 rounded-full blur-2xl ${step.halo}`}
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={index}
                initial={{ opacity: 0, scale: 0.86, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: -8 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="relative">
                <div
                  className={`flex h-24 w-24 items-center justify-center rounded-[28px] shadow-2xl shadow-black/20 ring-4 ring-white/20 ${
                    step.appIcon ? 'bg-app-panel/85' : `bg-gradient-to-br ${step.orb} text-white`
                  }`}>
                  {index === 0 ? (
                    <ArcivoLogo size={56} className="!rounded-[18px] !bg-transparent !shadow-none" />
                  ) : step.appIcon ? (
                    <AppIcon name={step.appIcon} size={86} />
                  ) : (
                    <Icon className="h-11 w-11" strokeWidth={1.8} />
                  )}
                </div>
                {step.chips.slice(0, 3).map((chip, chipIndex) => {
                  const ChipIcon = chip.icon;
                  const positions = [
                    '-left-24 -top-2 sm:-left-28',
                    '-right-24 -top-2 sm:-right-28',
                    '-bottom-2 left-1/2 -translate-x-1/2 translate-y-6',
                  ];
                  return (
                    <span
                      key={chip.label}
                      className={`absolute ${positions[chipIndex]} inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-app-border/15 bg-app-panel/95 px-2.5 py-1 text-[9.5px] font-semibold text-app-text shadow-lg shadow-black/5 backdrop-blur`}>
                      <ChipIcon className="h-3 w-3 text-app-accent" />
                      {chip.label}
                    </span>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="mt-6 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-app-accent">
                {step.eyebrow}
              </p>
              <h2
                id="welcome-tour-title"
                className="mt-1.5 text-xl font-bold tracking-tight text-app-text">
                {index === 0 && firstName ? `Welcome to Arcivo, ${firstName}` : step.title}
              </h2>
              <p className="mx-auto mt-2 max-w-[410px] text-[12.5px] leading-relaxed text-app-muted">
                {step.body}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="mt-5 flex items-center justify-center gap-1.5" aria-label="Tour progress">
            {steps.map((item, dotIndex) => (
              <button
                key={item.title}
                type="button"
                aria-label={`Go to step ${dotIndex + 1}: ${item.title}`}
                aria-current={dotIndex === index ? 'step' : undefined}
                onClick={() => setIndex(dotIndex)}
                className={`h-1.5 rounded-full transition-all ${
                  dotIndex === index ? 'w-5 bg-app-accent' : 'w-1.5 bg-app-border/25 hover:bg-app-border/40'
                }`}
              />
            ))}
          </div>

          <div className="mt-5 flex items-center gap-2">
            <button
              type="button"
              disabled={index === 0}
              onClick={back}
              className="inline-flex items-center gap-1.5 rounded-xl border border-app-border/15 px-3 py-2 text-[11px] font-semibold text-app-text transition-colors hover:bg-app-hover/10 disabled:cursor-default disabled:opacity-0">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <button
              ref={primaryRef}
              type="button"
              onClick={next}
              className="ml-auto inline-flex items-center gap-2 rounded-xl bg-app-text px-4 py-2 text-[11.5px] font-semibold text-app-bg transition-transform hover:-translate-y-0.5">
              {isLast ? (
                <>
                  Start exploring
                  <Sparkles className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
