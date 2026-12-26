import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bookmark,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  UserRound,
} from 'lucide-react';

interface LoginViewProps {
  workspaceUrl: string;
  busy: boolean;
  error: string | null;
  onSubmit: (identifier: string, password: string) => void;
}

const inputClass =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] py-2.5 pl-9 pr-9 text-xs text-brand-ink-50 outline-none transition placeholder:text-brand-ink-400 focus:border-brand-berry-500/60 focus:bg-white/[0.06] focus:ring-1 focus:ring-brand-berry-500/40 disabled:opacity-60';

export function LoginView({ workspaceUrl, busy, error, onSubmit }: LoginViewProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    onSubmit(identifier, password);
  };

  let signupHref = workspaceUrl;
  try {
    signupHref = new URL('/auth?mode=signup', workspaceUrl).href;
  } catch {
    // Keep the workspace URL as a fallback link.
  }

  return (
    <div className="w-full p-5 text-brand-ink-50 sm:p-6">
      <div className="mx-auto mb-5 flex w-full max-w-sm flex-col items-center text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-berry-600 to-brand-coral-500 text-white shadow-lg shadow-brand-berry-950/50">
          <Bookmark className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-base font-bold tracking-tight text-white">Sign in to Arcivo</h1>
        <p className="mt-1 max-w-[280px] text-[11px] leading-relaxed text-brand-ink-300">
          Use the same account as your Arcivo workspace to sync every save.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mx-auto mb-3 flex w-full max-w-sm items-start gap-2 rounded-xl border border-brand-berry-500/25 bg-brand-berry-500/10 px-3 py-2 text-[11px] leading-relaxed text-brand-coral-200"
        >
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-coral-300" aria-hidden="true" />
          <span className="min-w-0">{error}</span>
        </div>
      )}

      <form className="mx-auto w-full max-w-sm space-y-3" onSubmit={handleSubmit}>
        <div>
          <label
            htmlFor="extension-identifier"
            className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-brand-ink-300"
          >
            Username or email
          </label>
          <div className="relative">
            <UserRound
              className="pointer-events-none absolute left-3 top-3 h-3.5 w-3.5 text-brand-ink-400"
              aria-hidden="true"
            />
            <input
              id="extension-identifier"
              type="text"
              autoCapitalize="none"
              spellCheck={false}
              required
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="Your username or email"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="extension-password"
            className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-brand-ink-300"
          >
            Password
          </label>
          <div className="relative">
            <LockKeyhole
              className="pointer-events-none absolute left-3 top-3 h-3.5 w-3.5 text-brand-ink-400"
              aria-hidden="true"
            />
            <input
              id="extension-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={1}
              maxLength={72}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Your password"
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-2 rounded-lg p-1 text-brand-ink-400 transition-colors hover:text-brand-ink-100"
            >
              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <button type="submit" disabled={busy} className="arcivo-btn-primary w-full py-2.5">
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Signing in…
            </>
          ) : (
            <>
              Sign in <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <p className="mx-auto mt-4 max-w-sm text-center text-[10px] leading-relaxed text-brand-ink-400">
        No account yet?{' '}
        <a
          href={signupHref}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-brand-coral-300 hover:text-brand-coral-200"
        >
          Create one in the workspace ↗
        </a>
      </p>
    </div>
  );
}
