import type { ReactNode } from 'react';
import { AlertCircle, Loader2, type LucideIcon } from 'lucide-react';
import { initials } from './lib/metadata';
import type { ExtensionUser } from './lib/types';

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function Spinner({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return <Loader2 className={cx('animate-spin', className)} aria-hidden="true" />;
}

export function Label({
  icon: Icon,
  children,
  htmlFor,
  action,
}: {
  icon?: LucideIcon;
  children: ReactNode;
  htmlFor?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label htmlFor={htmlFor} className="arcivo-label">
        {Icon ? <Icon className="h-3.5 w-3.5 text-brand-coral-400" aria-hidden="true" /> : null}
        {children}
      </label>
      {action}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-5 py-9 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-brand-berry-600/30 to-brand-coral-500/10 text-brand-coral-300">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-xs font-semibold text-brand-ink-100">{title}</p>
      {body ? <p className="mt-1 max-w-[260px] text-[10.5px] leading-relaxed text-brand-ink-400">{body}</p> : null}
      {action ? <div className="mt-3.5">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-brand-berry-500/30 bg-brand-berry-500/10 px-3 py-2 text-[10.5px] leading-relaxed text-brand-coral-200"
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-coral-300" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={cx(
        'flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5 transition hover:border-white/10',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      <span className="min-w-0">
        <span className="block text-[11.5px] font-semibold text-brand-ink-100">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-[10px] leading-relaxed text-brand-ink-400">{description}</span>
        ) : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors',
          checked
            ? 'border-brand-berry-500/60 bg-brand-berry-600'
            : 'border-white/10 bg-brand-ink-800',
        )}
      >
        <span
          className={cx(
            'absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-white shadow transition-all',
            checked ? 'left-[18px]' : 'left-[3px]',
          )}
        />
      </button>
    </label>
  );
}

export function Avatar({
  user,
  size = 'sm',
}: {
  user: Pick<ExtensionUser, 'fullName' | 'avatarUrl'>;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass = size === 'lg' ? 'h-12 w-12 text-sm' : size === 'md' ? 'h-9 w-9 text-xs' : 'h-6 w-6 text-[9px]';
  if (user.avatarUrl) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.fullName}
        referrerPolicy="no-referrer"
        className={cx(sizeClass, 'shrink-0 rounded-full object-cover ring-1 ring-white/15')}
      />
    );
  }
  return (
    <span
      className={cx(
        sizeClass,
        'flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-berry-600 to-brand-coral-500 font-bold text-white ring-1 ring-white/15',
      )}
    >
      {initials(user.fullName)}
    </span>
  );
}
