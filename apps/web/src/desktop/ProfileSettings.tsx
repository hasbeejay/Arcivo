import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CalendarDays,
  Camera,
  Clock3,
  Link2,
  Mail,
  MapPin,
  Shield,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { UpdateProfileInput, User } from '../types';
import { isStrongPassword } from '../lib/password';
import { PasswordChecklist } from '../components/auth/PasswordChecklist';
import { Panel, SectionTitle, settingsButton, settingsInput, settingsSubmit } from './SettingsControls';

interface ProfileSettingsProps {
  user: User | null;
  onUpdateProfile: (input: UpdateProfileInput) => Promise<void>;
  onChangePassword: (currentPassword: string | undefined, newPassword: string) => Promise<void>;
  onDeleteAccount: (password: string) => Promise<void>;
  onCancelAccountDeletion: () => Promise<void>;
}

const dangerButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-brand-berry-500/30 bg-brand-berry-500/10 px-3 py-2 text-xs font-semibold text-app-danger transition-colors hover:bg-brand-berry-500/15 disabled:cursor-not-allowed disabled:opacity-50';

function formatDeletionDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
}

function normalizeWebsite(raw: string): string | null | undefined {
  const value = raw.trim();
  if (!value) return null;
  if (/\s/.test(value)) return undefined;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      !url.hostname.includes('.') ||
      url.username ||
      url.password
    ) {
      return undefined;
    }
    return withScheme;
  } catch {
    return undefined;
  }
}

async function prepareAvatar(file: File): Promise<string> {
  if (!/^image\/(?:jpe?g|png|webp|avif|gif)$/i.test(file.type) || file.size > 8_000_000) {
    throw new Error('Choose a JPG, PNG, WebP, AVIF, or GIF under 8 MB.');
  }
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement('canvas');
    const size = Math.min(image.naturalWidth, image.naturalHeight, 320);
    const crop = Math.min(image.naturalWidth, image.naturalHeight);
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context || !size) throw new Error('Could not open that photo.');
    context.drawImage(image, (image.naturalWidth - crop) / 2, (image.naturalHeight - crop) / 2, crop, crop, 0, 0, size, size);
    return canvas.toDataURL('image/webp', 0.88);
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function ProfileSettings({
  user,
  onUpdateProfile,
  onChangePassword,
  onDeleteAccount,
  onCancelAccountDeletion,
}: ProfileSettingsProps) {
  const savedName = user?.fullName ?? '';
  const savedUsername = user?.username ?? '';
  const savedAvatar = user?.avatarUrl ?? '';
  const savedAge = user?.age != null ? String(user.age) : '';
  const savedOccupation = user?.occupation ?? '';
  const savedBio = user?.bio ?? '';
  const savedLocation = user?.location ?? '';
  const savedWebsite = user?.website ?? '';

  const [name, setName] = useState(savedName);
  const [username, setUsername] = useState(savedUsername);
  const [avatar, setAvatar] = useState(savedAvatar);
  const [age, setAge] = useState(savedAge);
  const [occupation, setOccupation] = useState(savedOccupation);
  const [bio, setBio] = useState(savedBio);
  const [location, setLocation] = useState(savedLocation);
  const [website, setWebsite] = useState(savedWebsite);
  const [failedAvatar, setFailedAvatar] = useState('');
  const [urlEditor, setUrlEditor] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setName(savedName);
    setUsername(savedUsername);
    setAvatar(savedAvatar);
    setAge(savedAge);
    setOccupation(savedOccupation);
    setBio(savedBio);
    setLocation(savedLocation);
    setWebsite(savedWebsite);
  }, [
    savedName,
    savedUsername,
    savedAvatar,
    savedAge,
    savedOccupation,
    savedBio,
    savedLocation,
    savedWebsite,
  ]);

  const cleanName = name.trim();
  const cleanUsername = username.trim().toLowerCase();
  const usernameChanged = cleanUsername !== savedUsername;
  const validUsername = !usernameChanged || /^[a-z0-9_]{3,30}$/.test(cleanUsername);

  const cleanAge = age.trim();
  const ageNumber = cleanAge === '' ? null : Number(cleanAge);
  const validAge =
    cleanAge === '' ||
    (Number.isInteger(ageNumber) && ageNumber !== null && ageNumber >= 13 && ageNumber <= 120);
  const ageChanged =
    (ageNumber !== null && Number.isInteger(ageNumber) ? String(ageNumber) : cleanAge) !== savedAge;

  const cleanOccupation = occupation.trim();
  const validOccupation =
    cleanOccupation === '' || (cleanOccupation.length >= 2 && cleanOccupation.length <= 80);
  const occupationChanged = cleanOccupation !== savedOccupation;

  const cleanBio = bio.trim();
  const validBio = cleanBio.length <= 280;
  const bioChanged = cleanBio !== savedBio;

  const cleanLocation = location.trim();
  const validLocation = cleanLocation.length <= 80;
  const locationChanged = cleanLocation !== savedLocation;

  const normalizedWebsite = normalizeWebsite(website);
  const websiteInvalid = normalizedWebsite === undefined;
  const cleanWebsite = normalizedWebsite ?? '';
  const websiteChanged = !websiteInvalid && cleanWebsite !== savedWebsite;

  const dirty =
    cleanName !== savedName ||
    usernameChanged ||
    avatar !== savedAvatar ||
    ageChanged ||
    occupationChanged ||
    bioChanged ||
    locationChanged ||
    websiteChanged;
  const valid =
    validUsername &&
    validAge &&
    validOccupation &&
    validBio &&
    validLocation &&
    !websiteInvalid;
  const initials = (cleanName || savedUsername || 'Arcivo')
    .split(/\s+/)
    .slice(0, 2)
    .map(word => word[0]?.toUpperCase())
    .join('');
  const previewMeta = [
    cleanOccupation,
    cleanLocation,
    ageNumber !== null && Number.isInteger(ageNumber) ? `${ageNumber} yrs` : '',
  ].filter(Boolean);

  const discard = () => {
    setName(savedName);
    setUsername(savedUsername);
    setAvatar(savedAvatar);
    setAge(savedAge);
    setOccupation(savedOccupation);
    setBio(savedBio);
    setLocation(savedLocation);
    setWebsite(savedWebsite);
    setFailedAvatar('');
    setUrlEditor(false);
    setMessage('');
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!dirty || !valid || cleanName.length < 2 || busy || loadingPhoto) return;
    setBusy(true);
    setMessage('');
    try {
      await onUpdateProfile({
        ...(cleanName !== savedName ? { fullName: cleanName } : {}),
        ...(usernameChanged ? { username: cleanUsername } : {}),
        ...(avatar !== savedAvatar ? { avatarUrl: avatar || null } : {}),
        ...(ageChanged ? { age: ageNumber } : {}),
        ...(occupationChanged ? { occupation: cleanOccupation || null } : {}),
        ...(bioChanged ? { bio: cleanBio || null } : {}),
        ...(locationChanged ? { location: cleanLocation || null } : {}),
        ...(websiteChanged ? { website: cleanWebsite || null } : {}),
      });
      setWebsite(cleanWebsite);
      setMessage('Profile saved.');
      setUrlEditor(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save your profile.');
    } finally {
      setBusy(false);
    }
  };

  const usePhotoUrl = () => {
    try {
      const url = new URL(urlDraft.trim());
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
      setAvatar(url.href);
      setFailedAvatar('');
      setUrlEditor(false);
      setMessage('');
    } catch {
      setMessage('Enter a valid image URL.');
    }
  };

  const uploadPhoto = async (file: File) => {
    setLoadingPhoto(true);
    setMessage('');
    try {
      setAvatar(await prepareAvatar(file));
      setFailedAvatar('');
      setUrlEditor(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not open that photo.');
    } finally {
      setLoadingPhoto(false);
    }
  };

  const generatedEmail = Boolean(
    user?.email && user?.username && user.email === `${user.username}@arcivo.app`,
  );

  return (
    <>
      <Panel>
        <SectionTitle icon={UserRound} title="Profile" />
        <p className="mt-1 text-[11px] leading-relaxed text-app-muted">
          Personalize how you appear across your Arcivo archive.
        </p>
        <form onSubmit={save} className="mt-3">
          <fieldset disabled={busy || loadingPhoto} className="min-w-0 space-y-4">
            <div className="rounded-xl border border-app-accent/10 bg-app-accent/5 p-3">
              <div className="flex flex-wrap items-center gap-3">
                <div aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-app-accent text-lg font-bold text-app-on-accent">
                  {avatar && failedAvatar !== avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" onError={() => setFailedAvatar(avatar)} className="h-full w-full object-cover" /> : initials}
                </div>
                <div className="min-w-32 flex-1">
                  <p className="truncate text-sm font-semibold text-app-text">{cleanName || 'Arcivo profile'}</p>
                  <p className="truncate text-xs text-app-muted">{cleanUsername ? `@${cleanUsername}` : user?.email}</p>
                  {previewMeta.length > 0 && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-app-subtle">
                      {cleanOccupation && <span className="inline-flex items-center gap-1"><Briefcase size={10} />{cleanOccupation}</span>}
                      {cleanLocation && <span className="inline-flex items-center gap-1"><MapPin size={10} />{cleanLocation}</span>}
                      {ageNumber !== null && Number.isInteger(ageNumber) && <span className="inline-flex items-center gap-1"><CalendarDays size={10} />{ageNumber}</span>}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className={`${settingsButton} relative cursor-pointer focus-within:ring-2 focus-within:ring-app-accent/50`}><Camera size={14} />{loadingPhoto ? 'Preparing…' : 'Upload photo'}
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="sr-only" onChange={event => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file) void uploadPhoto(file);
                    }} />
                  </label>
                  <button type="button" className={settingsButton} aria-expanded={urlEditor} onClick={() => { setUrlDraft(avatar.startsWith('http') ? avatar : ''); setUrlEditor(!urlEditor); setMessage(''); }}><Link2 size={14} />Photo URL</button>
                  {avatar && <button type="button" aria-label="Remove photo" title="Remove photo" className={settingsButton} onClick={() => { setAvatar(''); setUrlEditor(false); setMessage(''); }}><X size={15} /></button>}
                </div>
              </div>
              {cleanBio && <p className="mt-2.5 border-t border-app-border/10 pt-2.5 text-[11.5px] leading-relaxed text-app-muted">{cleanBio}</p>}
            </div>

            {urlEditor && <div>
              <label htmlFor="profile-photo-url" className="block text-xs font-semibold text-app-text">Image URL</label>
              <div className="mt-1.5 flex gap-2"><input id="profile-photo-url" autoFocus inputMode="url" value={urlDraft} onChange={event => setUrlDraft(event.target.value)} placeholder="https://…" className={settingsInput}
                onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); usePhotoUrl(); } }} />
                <button type="button" className={settingsButton} onClick={usePhotoUrl}>Use URL</button></div>
            </div>}
            {avatar && failedAvatar === avatar && <p role="status" className="text-xs text-app-muted">The photo could not be loaded. Try another image.</p>}

            <div className="grid gap-3 min-[520px]:grid-cols-2">
              <label className="space-y-1.5 text-xs font-semibold text-app-text">Display name
                <input autoComplete="name" value={name} onChange={event => { setName(event.target.value); setMessage(''); }} minLength={2} maxLength={100} required className={settingsInput} />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-app-text">Username
                <input autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={event => { setUsername(event.target.value); setMessage(''); }} maxLength={30} aria-invalid={!validUsername} className={settingsInput} />
              </label>
            </div>
            {!validUsername && <p className="text-xs text-app-muted">Use 3–30 letters, numbers, or underscores for your username.</p>}

            <div className="grid gap-3 min-[520px]:grid-cols-2">
              <label className="space-y-1.5 text-xs font-semibold text-app-text">Age
                <input type="number" inputMode="numeric" min={13} max={120} step={1} value={age} onChange={event => { setAge(event.target.value); setMessage(''); }} maxLength={3} aria-invalid={!validAge} placeholder="e.g. 21" className={settingsInput} />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-app-text">Occupation
                <input autoComplete="organization-title" value={occupation} onChange={event => { setOccupation(event.target.value); setMessage(''); }} maxLength={80} aria-invalid={!validOccupation} placeholder="Student, Designer, Researcher…" className={settingsInput} />
              </label>
            </div>
            {!validAge && <p className="text-xs text-app-muted">Enter an age between 13 and 120, or leave it blank.</p>}
            {!validOccupation && <p className="text-xs text-app-muted">Use 2–80 characters for your occupation, or leave it blank.</p>}

            <div className="grid gap-3 min-[520px]:grid-cols-2">
              <label className="space-y-1.5 text-xs font-semibold text-app-text">Location
                <input autoComplete="address-level2" value={location} onChange={event => { setLocation(event.target.value); setMessage(''); }} maxLength={80} aria-invalid={!validLocation} placeholder="City, Country" className={settingsInput} />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-app-text">Website
                <input type="text" inputMode="url" autoCapitalize="none" spellCheck={false} value={website} onChange={event => { setWebsite(event.target.value); setMessage(''); }} maxLength={200} aria-invalid={websiteInvalid} placeholder="yourwebsite.com" className={settingsInput} />
              </label>
            </div>
            {websiteInvalid && <p className="text-xs text-app-muted">Enter a valid website address, like https://example.com.</p>}

            <label className="block space-y-1.5 text-xs font-semibold text-app-text">
              <span className="flex items-center justify-between gap-2">
                Bio
                <span className="text-[10px] font-normal tabular-nums text-app-subtle">{bio.length}/280</span>
              </span>
              <textarea
                value={bio}
                onChange={event => { setBio(event.target.value); setMessage(''); }}
                maxLength={280}
                rows={3}
                placeholder="A short note about you and what you like to archive."
                className={`${settingsInput} resize-y`}
              />
            </label>

            {user?.email && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-app-border/10 bg-app-panel/60 px-3 py-2 text-xs text-app-muted">
                <Mail size={13} className="shrink-0 text-app-subtle" />
                <span className="font-semibold text-app-text">Sign-in email</span>
                <span className="break-all">{user.email}</span>
                {generatedEmail && (
                  <span className="w-full text-[10px] text-app-subtle">
                    Generated from your username and updated when you change it.
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-app-border/10 pt-3">
              {message && <p role="status" className="mr-auto text-xs text-app-muted">{message}</p>}
              <button type="button" className={settingsButton} disabled={!dirty && !urlEditor} onClick={discard}>Discard changes</button>
              <button type="submit" className={settingsSubmit} disabled={!dirty || !valid || cleanName.length < 2 || Boolean(avatar && avatar === failedAvatar)}>{busy ? 'Saving…' : 'Save profile'}</button>
            </div>
          </fieldset>
        </form>
      </Panel>
      <PasswordSettings onChangePassword={onChangePassword} />
      <DangerZone
        user={user}
        onDeleteAccount={onDeleteAccount}
        onCancelAccountDeletion={onCancelAccountDeletion}
      />
    </>
  );
}

function DangerZone({
  user,
  onDeleteAccount,
  onCancelAccountDeletion,
}: Pick<ProfileSettingsProps, 'user' | 'onDeleteAccount' | 'onCancelAccountDeletion'>) {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const scheduled = Boolean(user?.deletionScheduledFor);
  const scheduledFor = formatDeletionDate(user?.deletionScheduledFor);

  const schedule = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setMessage('');
    try {
      await onDeleteAccount(password);
      setPassword('');
      setConfirming(false);
      setMessage('Account deletion scheduled.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not schedule account deletion.');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await onCancelAccountDeletion();
      setMessage('Account deletion canceled.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not cancel account deletion.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel className={scheduled ? 'border-amber-500/25' : 'border-brand-berry-500/15'}>
      <SectionTitle icon={Trash2} title="Delete account" />
      {scheduled ? (
        <div className="mt-2.5 space-y-2.5">
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Clock3 size={14} />
              Deletion scheduled
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-app-muted">
              Your account and all of your Arcivo content will be permanently removed on{' '}
              <strong className="font-semibold text-app-text">{scheduledFor || 'the scheduled date'}</strong>.
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-app-muted">
              Changed your mind? Log back in before then and choose “Cancel deletion & restore account” on the
              prompt. Your username stays reserved until the account is removed.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {message && <p role="status" className="mr-auto text-xs text-app-muted">{message}</p>}
            <button type="button" disabled={busy} onClick={() => void cancel()} className={dangerButton}>
              {busy ? 'Canceling…' : 'Cancel deletion'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 space-y-2.5">
          <p className="text-[11.5px] leading-relaxed text-app-muted">
            Permanently delete your Arcivo account and all of your saves, folders, notes, tags, and collections.
            Deletion is scheduled 7 days from now — your username stays reserved during that time, then becomes available again once the account is removed.
          </p>
          {confirming ? (
            <form onSubmit={schedule} className="space-y-2.5 rounded-lg border border-brand-berry-500/20 bg-brand-berry-500/5 p-3">
              <div className="flex items-start gap-2 text-[11.5px] leading-relaxed text-app-muted">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-app-danger" />
                <p>Enter your password to schedule deletion. You'll be logged out right away and can restore the account by signing back in within 7 days.</p>
              </div>
              <label className="block space-y-1 text-xs font-semibold text-app-text">
                Password
                <input
                  autoFocus
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={event => { setPassword(event.target.value); setMessage(''); }}
                  maxLength={72}
                  required
                  placeholder="Enter your password"
                  className={settingsInput}
                />
              </label>
              {message && <p role="alert" className="text-xs text-app-danger">{message}</p>}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button type="button" className={settingsButton} disabled={busy} onClick={() => { setConfirming(false); setPassword(''); setMessage(''); }}>Keep account</button>
                <button type="submit" disabled={!password || busy} className={dangerButton}>{busy ? 'Scheduling…' : 'Schedule deletion'}</button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {message && <p role="status" className="mr-auto text-xs text-app-muted">{message}</p>}
              <button type="button" className={dangerButton} onClick={() => { setConfirming(true); setMessage(''); }}>
                <Trash2 size={14} />
                Delete account
              </button>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

function PasswordSettings({ onChangePassword }: Pick<ProfileSettingsProps, 'onChangePassword'>) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const mismatch = Boolean(confirm && confirm !== next);
  const validNext = isStrongPassword(next);
  const type = show ? 'text' : 'password';

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !validNext || next !== confirm) return;
    setBusy(true);
    setMessage('');
    try {
      await onChangePassword(current || undefined, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      setShow(false);
      setMessage('Password updated.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update the password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <SectionTitle icon={Shield} title="Password" />
      <form onSubmit={save} className="mt-3">
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <label className="block space-y-1 text-xs font-semibold text-app-text">Current password
            <input type={type} autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} maxLength={72} placeholder="If you already have a password" className={settingsInput} />
          </label>
          <div className="grid gap-3 min-[520px]:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-app-text">New password
              <input type={type} autoComplete="new-password" value={next} onChange={event => setNext(event.target.value)} minLength={8} maxLength={72} placeholder="Create a strong password" className={settingsInput} />
            </label>
            <label className="space-y-1 text-xs font-semibold text-app-text">Confirm password
              <input type={type} autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} maxLength={72} aria-invalid={mismatch} className={settingsInput} />
            </label>
          </div>
          <div className="rounded-lg border border-app-border/10 bg-app-hover/5 px-2.5 py-2">
            <PasswordChecklist password={next} />
          </div>
          {mismatch && <p className="text-xs text-app-muted">Passwords must match.</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-app-muted"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} className="accent-app-accent" />Show passwords</label>
            <button type="submit" disabled={!validNext || next !== confirm} className={settingsButton}>{busy ? 'Updating…' : 'Update password'}</button>
          </div>
          {message && <p role="status" className="text-xs text-app-muted">{message}</p>}
        </fieldset>
      </form>
    </Panel>
  );
}
