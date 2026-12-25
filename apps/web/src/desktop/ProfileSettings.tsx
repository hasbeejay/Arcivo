import { useEffect, useState, type FormEvent } from 'react';
import { Camera, Link2, Shield, UserRound, X } from 'lucide-react';
import type { User } from '../types';
import { Panel, SectionTitle, settingsButton, settingsInput, settingsSubmit } from './SettingsControls';

type ProfileUpdate = { fullName?: string; username?: string; avatarUrl?: string | null };

interface ProfileSettingsProps {
  user: User | null;
  onUpdateProfile: (input: ProfileUpdate) => Promise<void>;
  onChangePassword: (currentPassword: string | undefined, newPassword: string) => Promise<void>;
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

export function ProfileSettings({ user, onUpdateProfile, onChangePassword }: ProfileSettingsProps) {
  const savedName = user?.fullName ?? '';
  const savedUsername = user?.username ?? '';
  const savedAvatar = user?.avatarUrl ?? '';
  const [name, setName] = useState(savedName);
  const [username, setUsername] = useState(savedUsername);
  const [avatar, setAvatar] = useState(savedAvatar);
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
  }, [savedName, savedUsername, savedAvatar]);

  const cleanName = name.trim();
  const cleanUsername = username.trim().toLowerCase();
  const usernameChanged = cleanUsername !== savedUsername;
  const validUsername = !usernameChanged || /^[a-z0-9_]{3,30}$/.test(cleanUsername);
  const dirty = cleanName !== savedName || usernameChanged || avatar !== savedAvatar;
  const initials = (cleanName || savedUsername || 'Arcivo').split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase()).join('');

  const discard = () => {
    setName(savedName);
    setUsername(savedUsername);
    setAvatar(savedAvatar);
    setFailedAvatar('');
    setUrlEditor(false);
    setMessage('');
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!dirty || cleanName.length < 2 || !validUsername || busy || loadingPhoto) return;
    setBusy(true);
    setMessage('');
    try {
      await onUpdateProfile({
        ...(cleanName !== savedName ? { fullName: cleanName } : {}),
        ...(usernameChanged ? { username: cleanUsername } : {}),
        ...(avatar !== savedAvatar ? { avatarUrl: avatar || null } : {}),
      });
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

  return (
    <>
      <Panel>
        <SectionTitle icon={UserRound} title="Profile" />
        <form onSubmit={save} className="mt-3">
          <fieldset disabled={busy || loadingPhoto} className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-app-accent/10 bg-app-accent/5 p-3">
              <div aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-app-accent text-lg font-bold text-app-on-accent">
                {avatar && failedAvatar !== avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" onError={() => setFailedAvatar(avatar)} className="h-full w-full object-cover" /> : initials}
              </div>
              <div className="min-w-32 flex-1">
                <p className="truncate text-sm font-semibold text-app-text">{cleanName || 'Arcivo profile'}</p>
                <p className="truncate text-xs text-app-muted">{cleanUsername ? `@${cleanUsername}` : user?.email}</p>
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
            {user?.email && <p className="break-all text-xs text-app-muted"><span className="font-semibold text-app-text">Sign-in email</span> · {user.email}</p>}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-app-border/10 pt-3">
              {message && <p role="status" className="mr-auto text-xs text-app-muted">{message}</p>}
              <button type="button" className={settingsButton} disabled={!dirty && !urlEditor} onClick={discard}>Discard changes</button>
              <button type="submit" className={settingsSubmit} disabled={!dirty || !validUsername || cleanName.length < 2 || Boolean(avatar && avatar === failedAvatar)}>{busy ? 'Saving…' : 'Save profile'}</button>
            </div>
          </fieldset>
        </form>
      </Panel>
      <PasswordSettings onChangePassword={onChangePassword} />
    </>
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
  const type = show ? 'text' : 'password';

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || next.length < 8 || next !== confirm) return;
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
              <input type={type} autoComplete="new-password" value={next} onChange={event => setNext(event.target.value)} minLength={8} maxLength={72} placeholder="At least 8 characters" className={settingsInput} />
            </label>
            <label className="space-y-1 text-xs font-semibold text-app-text">Confirm password
              <input type={type} autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} maxLength={72} aria-invalid={mismatch} className={settingsInput} />
            </label>
          </div>
          {mismatch && <p className="text-xs text-app-muted">Passwords must match.</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-app-muted"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} className="accent-app-accent" />Show passwords</label>
            <button type="submit" disabled={next.length < 8 || next !== confirm} className={settingsButton}>{busy ? 'Updating…' : 'Update password'}</button>
          </div>
          {message && <p role="status" className="text-xs text-app-muted">{message}</p>}
        </fieldset>
      </form>
    </Panel>
  );
}
