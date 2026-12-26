import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArcivoLogo } from '../components/ArcivoLogo';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CalendarDays,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Check,
  CircleAlert,
  Mail,
  Moon,
  Sun,
  UserRound,
} from 'lucide-react';
import { GoogleSignInButton } from '../components/auth/GoogleSignInButton';
import { AuthShowcase } from '../components/auth/AuthShowcase';
import { PasswordChecklist } from '../components/auth/PasswordChecklist';
import { useTheme } from '../hooks/useTheme';
import { checkUsernameAvailability, useAuthStore } from '../store/auth';
import { EASE_OUT } from '../components/ui/Reveal';
import { isStrongPassword } from '../lib/password';

type AuthMode = 'login' | 'register';

type UsernameCheckState = 'idle' | 'checking' | 'available' | 'taken' | 'error';

interface UsernameCheck {
  state: UsernameCheckState;
  username: string;
  suggestions: string[];
}

const inputClass =
  'w-full rounded-xl border border-app-control bg-app-panel py-3 pl-11 pr-11 text-sm text-app-text placeholder:text-app-subtle outline-none transition-colors focus:border-app-accent focus:ring-2 focus:ring-app-accent/15';

const usernamePattern = /^[a-zA-Z0-9_]{3,30}$/;
const emailDomain = '@arcivo.app';

export default function AuthPage() {
  const { isDark, toggleTheme } = useTheme();
  const [params, setParams] = useSearchParams();
  const mode: AuthMode = params.get('mode') === 'signup' ? 'register' : 'login';
  const isRegistering = mode === 'register';

  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const busy = useAuthStore((state) => state.busy);
  const error = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);
  const reduced = useReducedMotion();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [age, setAge] = useState('');
  const [occupation, setOccupation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [usernameCheck, setUsernameCheck] = useState<UsernameCheck>({
    state: 'idle',
    username: '',
    suggestions: [],
  });

  const name = identifier.trim();
  const normalizedName = name.toLowerCase();
  const validName = usernamePattern.test(name);
  const passwordValid = isStrongPassword(password);
  const ageNumber = Number(age);
  const validAge = age.trim() !== '' && Number.isInteger(ageNumber) && ageNumber >= 13 && ageNumber <= 120;
  const cleanOccupation = occupation.trim();
  const validOccupation = cleanOccupation.length >= 2 && cleanOccupation.length <= 80;

  useEffect(() => {
    if (!isRegistering || !validName) {
      setUsernameCheck({ state: 'idle', username: normalizedName, suggestions: [] });
      return;
    }

    let cancelled = false;
    setUsernameCheck({ state: 'checking', username: normalizedName, suggestions: [] });
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(normalizedName)
        .then((result) => {
          if (cancelled) return;
          setUsernameCheck({
            state: result.valid
              ? result.available
                ? 'available'
                : 'taken'
              : 'idle',
            username: normalizedName,
            suggestions: result.available ? [] : result.suggestions,
          });
        })
        .catch(() => {
          if (!cancelled) {
            setUsernameCheck({ state: 'error', username: normalizedName, suggestions: [] });
          }
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isRegistering, validName, normalizedName]);

  const nameState: UsernameCheckState | 'invalid' = !validName
    ? 'invalid'
    : usernameCheck.username === normalizedName
      ? usernameCheck.state
      : 'checking';
  const nameSuggestions =
    usernameCheck.username === normalizedName ? usernameCheck.suggestions : [];
  const usernameReady = nameState === 'available' || nameState === 'error';

  const ready = isRegistering
    ? validName && usernameReady && passwordValid && validAge && validOccupation
    : !!name && !!password;

  const switchMode = (nextMode: AuthMode) => {
    if (nextMode === mode || busy) return;
    clearError();
    setShowPassword(false);
    setCapsLock(false);
    setPassword('');
    if (identifier.includes('@')) setIdentifier('');
    setParams(nextMode === 'register' ? { mode: 'signup' } : {}, { replace: true });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !ready) return;

    if (isRegistering) {
      await register({
        username: name,
        password,
        age: ageNumber,
        occupation: cleanOccupation,
      });
      return;
    }

    await login(name, password);
  };

  const handlePasswordKey = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(event.getModifierState?.('CapsLock') ?? false);
  };

  return (
    <div className="relative isolate min-h-screen overflow-x-clip bg-app-bg">
      {/* Background */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="bg-grid mask-fade-b absolute inset-x-0 top-0 h-[620px] opacity-40" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_18%_65%,#729c912b,transparent_48%),radial-gradient(ellipse_at_83%_18%,#ff847c24,transparent_47%)]" />
      </div>

      <header className="absolute inset-x-0 top-0 z-30">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="group flex items-center gap-2.5" aria-label="Arcivo home">
            <ArcivoLogo className="motion-safe:transition-transform group-hover:scale-105" />
            <span className="text-sm font-extrabold tracking-[0.22em] text-app-text">ARCIVO</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-medium text-app-muted transition-colors hover:bg-app-hover/5 hover:text-app-text sm:flex">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to home
            </Link>
            <Link
              to="/"
              aria-label="Back to home"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-app-border/10 bg-app-panel/50 text-app-muted backdrop-blur-xl transition-colors hover:text-app-text sm:hidden">
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
            <button
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-app-border/10 bg-app-panel/50 text-app-muted backdrop-blur-xl transition-colors hover:bg-app-hover/10 hover:text-app-text">
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <div className="relative z-10 mx-auto grid min-h-screen w-full max-w-6xl items-center gap-12 px-5 pb-16 pt-24 sm:px-8 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14 lg:pt-20">
        <AuthShowcase username={isRegistering && validName ? normalizedName : undefined} />

        <motion.div
          initial={reduced ? false : { opacity: 0, y: 10, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.26, ease: EASE_OUT }}
          className="mx-auto w-full max-w-[450px]">
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-px rounded-[2rem] bg-gradient-to-tr from-brand-berry-500/30 via-brand-cream-400/20 to-brand-sage-400/25"
            />
            <div className="glass-panel noise relative overflow-hidden rounded-[2rem] p-6 shadow-[0_40px_100px_-40px_rgba(42,54,59,0.45)] sm:p-8">
              {/* Mode switch */}
              <div className="relative grid grid-cols-2 rounded-2xl border border-app-border/10 bg-app-hover/5 p-1">
                {[
                  { value: 'login' as const, label: 'Sign in' },
                  { value: 'register' as const, label: 'Create account' },
                ].map((option) => {
                  const active = mode === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => switchMode(option.value)}
                      aria-pressed={active}
                      className={`relative rounded-xl py-2 text-xs font-semibold transition-colors ${
                        active ? 'text-app-text' : 'text-app-muted hover:text-app-text'
                      }`}>
                      {active && (
                        <motion.span
                          layoutId={reduced ? undefined : "auth-mode-pill"}
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 rounded-xl border border-app-border/10 bg-app-card shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{option.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="my-5 min-h-[60px]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={mode}
                    initial={reduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    transition={{ duration: reduced ? 0 : 0.12, ease: EASE_OUT }}>
                    <h1 className="text-2xl font-extrabold tracking-tight text-app-text">
                      {isRegistering ? (
                        <>
                          Create your <span className="font-display text-gradient italic">archive</span>
                        </>
                      ) : (
                        'Welcome back'
                      )}
                    </h1>
                    <p className="mt-1 text-sm leading-relaxed text-app-muted">
                      {isRegistering
                        ? `Choose a username and we'll create your ${emailDomain} login email.`
                        : 'Pick up where you left off.'}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <AnimatePresence initial={false}>
                {error && (
                  <motion.div
                    key="auth-error"
                    role="alert"
                    aria-live="polite"
                    initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                    animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
                    exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                    transition={{ duration: 0.25, ease: EASE_OUT }}
                    className="overflow-hidden">
                    <div className="flex items-start gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2.5 text-[11px] leading-relaxed text-app-danger">
                      <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={handleSubmit} aria-busy={busy}>
                <div className="mb-4">
                  <label htmlFor="username" className="mb-2 block text-xs font-semibold text-app-text">
                    {isRegistering ? 'Username' : 'Username or email'}
                  </label>
                  <div className="relative">
                    <UserRound className="absolute left-3.5 top-3.5 h-4 w-4 text-app-subtle" />
                    <input
                      id="username" name="username" type="text" autoComplete="username"
                      spellCheck={false} autoCapitalize="none" autoCorrect="off" required
                      maxLength={isRegistering ? 30 : 254}
                      readOnly={busy}
                      aria-describedby={isRegistering ? 'name-help' : undefined}
                      aria-invalid={isRegistering && (nameState === 'taken' || (!!name && !validName))}
                      value={identifier}
                      onChange={event => {setIdentifier(event.target.value); if (error) clearError();}}
                      placeholder={isRegistering ? 'Choose a username' : 'Your username or email'}
                      className={inputClass}
                    />
                    {isRegistering && nameState === 'available' && (
                      <Check aria-hidden="true" className="absolute right-4 top-3.5 size-4 text-emerald-600 dark:text-emerald-400"/>
                    )}
                    {isRegistering && nameState === 'checking' && (
                      <Loader2 aria-hidden="true" className="absolute right-4 top-3.5 size-4 animate-spin text-app-subtle"/>
                    )}
                    {isRegistering && nameState === 'taken' && (
                      <CircleAlert aria-hidden="true" className="absolute right-4 top-3.5 size-4 text-app-danger"/>
                    )}
                  </div>

                  {isRegistering && (
                    <div id="name-help" className="mt-1.5 space-y-1.5" aria-live="polite">
                      {!validName ? (
                        <p className={`text-[11px] ${name ? 'text-app-accent' : 'text-app-muted'}`}>
                          3–30 letters, numbers or underscores
                        </p>
                      ) : nameState === 'checking' ? (
                        <p className="flex items-center gap-1.5 text-[11px] text-app-muted">
                          <Loader2 className="size-3 animate-spin" />
                          Checking availability…
                        </p>
                      ) : nameState === 'available' ? (
                        <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <Check className="size-3.5" />
                          {normalizedName} is available
                        </p>
                      ) : nameState === 'taken' ? (
                        <div>
                          <p className="flex items-center gap-1.5 text-[11px] font-medium text-app-danger">
                            <CircleAlert className="size-3.5" />
                            {normalizedName} is already taken
                          </p>
                          {nameSuggestions.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] text-app-muted">Suggestions:</span>
                              {nameSuggestions.map((suggestion) => (
                                <button
                                  key={suggestion}
                                  type="button"
                                  onClick={() => {
                                    setIdentifier(suggestion);
                                    if (error) clearError();
                                  }}
                                  className="rounded-full border border-app-accent/20 bg-app-accent/10 px-2 py-0.5 text-[10.5px] font-semibold text-app-accent transition-colors hover:bg-app-accent/20">
                                  {suggestion}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : nameState === 'error' ? (
                        <p className="text-[11px] text-app-muted">
                          Couldn't check availability right now — we'll verify when you create your account.
                        </p>
                      ) : null}

                      {validName && (
                        <p className="flex items-center gap-1.5 text-[11px] text-app-muted">
                          <Mail className="size-3.5 shrink-0 text-app-subtle" />
                          Login email:
                          <span className="font-medium text-app-text">{normalizedName}{emailDomain}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {isRegistering && (
                  <div className="mb-4 grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="age" className="mb-2 block text-xs font-semibold text-app-text">
                        Age
                      </label>
                      <div className="relative">
                        <CalendarDays className="absolute left-3.5 top-3.5 h-4 w-4 text-app-subtle" />
                        <input
                          id="age" name="age" type="number" inputMode="numeric"
                          min={13} max={120} step={1} required
                          readOnly={busy}
                          aria-invalid={Boolean(age) && !validAge}
                          value={age}
                          onChange={event => {setAge(event.target.value); if (error) clearError();}}
                          placeholder="21"
                          className={inputClass}
                        />
                      </div>
                      {Boolean(age) && !validAge && (
                        <p className="mt-1.5 text-[11px] text-app-danger">Enter an age from 13 to 120.</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="occupation" className="mb-2 block text-xs font-semibold text-app-text">
                        Occupation
                      </label>
                      <div className="relative">
                        <Briefcase className="absolute left-3.5 top-3.5 h-4 w-4 text-app-subtle" />
                        <input
                          id="occupation" name="occupation" type="text" autoComplete="organization-title"
                          required maxLength={80}
                          readOnly={busy}
                          aria-invalid={Boolean(cleanOccupation) && !validOccupation}
                          value={occupation}
                          onChange={event => {setOccupation(event.target.value); if (error) clearError();}}
                          placeholder="Student"
                          className={inputClass}
                        />
                      </div>
                      {Boolean(cleanOccupation) && !validOccupation && (
                        <p className="mt-1.5 text-[11px] text-app-danger">Use 2–80 characters.</p>
                      )}
                    </div>
                  </div>
                )}

                <div className="mb-1">
                  <label htmlFor="password" className="mb-2 block text-xs font-semibold text-app-text">
                    Password
                  </label>
                  <div className="relative">
                    <LockKeyhole className="absolute left-3.5 top-3.5 h-4 w-4 text-app-subtle" />
                    <input
                      id="password" name="password" readOnly={busy}
                      aria-describedby={isRegistering ? 'password-help' : undefined}
                      onBlur={() => setCapsLock(false)}
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={isRegistering ? 8 : 1}
                      maxLength={72}
                      autoComplete={isRegistering ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={event => {setPassword(event.target.value); if (error) clearError();}}
                      onKeyDown={handlePasswordKey}
                      onKeyUp={handlePasswordKey}
                      placeholder={isRegistering ? 'Create a strong password' : 'Your password'}
                      className={inputClass}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2.5 rounded-lg p-1.5 text-app-subtle transition-colors hover:bg-app-hover/10 hover:text-app-text">
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {isRegistering && (
                    <div
                      id="password-help"
                      className="mt-2 rounded-xl border border-app-border/10 bg-app-hover/5 px-2.5 py-2">
                      <PasswordChecklist password={password} />
                    </div>
                  )}

                  <AnimatePresence>
                    {capsLock && (
                      <motion.p
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        Caps Lock is on
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>

                <motion.button
                  type="submit"
                  disabled={busy || !ready}
                  whileTap={reduced ? undefined : { scale: 0.99 }}
                  className="group relative mt-5 flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl arcivo-primary px-4 py-3 text-sm font-semibold shadow-lg shadow-brand-berry-600/30 transition-all hover:-translate-y-0.5 hover:shadow-brand-berry-600/45 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0">
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {isRegistering ? 'Creating your archive…' : 'Signing in…'}
                    </>
                  ) : (
                    <>
                      {isRegistering ? 'Create account' : 'Sign in'}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </motion.button>
              </form>

              <GoogleSignInButton
                onCredential={credential => void loginWithGoogle(credential)}
                isDark={isDark}
                disabled={busy}
              />
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
