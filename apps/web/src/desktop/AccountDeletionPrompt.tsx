import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Clock3, LogOut, ShieldCheck } from 'lucide-react';

interface AccountDeletionPromptProps {
  deadline?: string | null;
  onCancelDeletion: () => Promise<void>;
  onLogout: () => void;
}

function formatDeadline(value: string | null | undefined): string {
  if (!value) return 'the scheduled date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'the scheduled date';
  return date.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
}

export function AccountDeletionPrompt({
  deadline,
  onCancelDeletion,
  onLogout,
}: AccountDeletionPromptProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    restoreRef.current?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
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
  }, []);

  const restore = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onCancelDeletion();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not restore the account. Try again.');
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="pointer-events-auto absolute inset-0 z-[200] flex items-center justify-center bg-app-ink/55 p-4 backdrop-blur-md">
      <motion.div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="deletion-prompt-title"
        aria-describedby="deletion-prompt-description"
        initial={{ scale: 0.94, y: 14 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
        className="w-[min(480px,calc(100vw-32px))] overflow-hidden rounded-3xl border border-brand-berry-500/25 bg-app-panel text-app-text shadow-2xl shadow-brand-berry-600/20">
        <div className="relative overflow-hidden border-b border-app-border/10 bg-gradient-to-br from-brand-berry-600/15 via-brand-coral-400/10 to-transparent px-6 pb-5 pt-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full bg-brand-berry-500/20 blur-3xl"
          />
          <div className="relative flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-berry-500/15 text-brand-berry-600 shadow-sm dark:text-brand-coral-300">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-app-danger">
                <Clock3 className="h-3 w-3" />
                Deletion pending
              </p>
              <h2
                id="deletion-prompt-title"
                className="mt-1 text-lg font-bold tracking-tight text-app-text">
                Your account is scheduled for deletion
              </h2>
            </div>
          </div>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p id="deletion-prompt-description" className="text-[12.5px] leading-relaxed text-app-muted">
            Your Arcivo account and everything in it — saves, folders, notes, tags, and collections — will be
            permanently removed on{' '}
            <strong className="font-semibold text-app-text">{formatDeadline(deadline)}</strong>. Until then,
            your username stays reserved.
          </p>

          <div className="space-y-2 rounded-2xl border border-app-border/10 bg-app-card/50 p-3.5">
            <button
              ref={restoreRef}
              type="button"
              disabled={busy}
              onClick={() => void restore()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-app-text px-4 py-2.5 text-xs font-semibold text-app-bg transition-transform hover:-translate-y-0.5 disabled:cursor-default disabled:opacity-60 disabled:hover:translate-y-0">
              <ShieldCheck className="h-4 w-4" />
              {busy ? 'Restoring your account…' : 'Cancel deletion & restore account'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onLogout}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-brand-berry-500/25 bg-brand-berry-500/10 px-4 py-2.5 text-xs font-semibold text-app-danger transition-colors hover:bg-brand-berry-500/15 disabled:opacity-60">
              <LogOut className="h-4 w-4" />
              Log out again & keep deletion scheduled
            </button>
          </div>

          <p className="text-center text-[10.5px] leading-relaxed text-app-subtle">
            Restoring keeps you signed in and clears the deletion. Logging out keeps the 7-day deletion timer
            running.
          </p>
          {error && (
            <p role="alert" className="rounded-xl border border-brand-berry-500/20 bg-brand-berry-500/5 px-3 py-2 text-xs font-medium text-app-danger">
              {error}
            </p>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
