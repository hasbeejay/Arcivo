import { SymbolIcon } from './SymbolIcon';
import { ArcivoLogo } from '../components/ArcivoLogo';
import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Chrome,
  Download,
  Folder as FolderIcon,
  Info,
  Layers,
  LogOut,
  Palette,
  Pencil,
  Plus,
  Puzzle,
  RefreshCw,
  Sparkles,
  Star,
  StickyNote,
  Tag as TagIcon,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { UpdateProfileInput, User } from '../types';
import { CreatorCredit } from '../components/CreatorCredit';
import type { FinderLocation } from './types';
import type { AccentChoice, DesktopPreferences, WallpaperId } from '../hooks/useAppearance';
import type { Theme } from '../hooks/useTheme';
import { AppIcon } from './AppIcon';
import { AppearanceSettings } from './AppearanceSettings';
import { ProfileSettings } from './ProfileSettings';
import { Panel, SectionTitle } from './SettingsControls';
import { settingsShortcutLabel, spotlightShortcutLabel, workspaceShortcuts } from './shortcuts';
import type { WorkspaceTag } from '../data/workspace';
import { useExtensionInstall } from '../components/ExtensionInstall';

export type SettingsTab = 'account' | 'appearance' | 'tags' | 'sync' | 'about';

interface SettingsWindowProps {
  user: User | null;
  theme: Theme;
  compact: boolean;
  tabRequest?: { tab: SettingsTab };
  counts: { resources: number; folders: number; favorites: number; notes: number };
  onThemeChange: (theme: Theme) => void;
  onLogout: () => void;
  onRefresh: () => void;
  onOpenFinder: (location?: FinderLocation) => void;
  onNewSave: () => void;
  accent: AccentChoice;
  preferences: DesktopPreferences;
  onPreferencesChange: (changes: Partial<DesktopPreferences>) => void;
  wallpaper: WallpaperId;
  customWallpaper: string | null;
  onAccentChange: (accent: AccentChoice) => void;
  onWallpaperChange: (wallpaper: WallpaperId) => void;
  onCustomWallpaperChange: (dataUrl: string | null) => void;
  onUpdateProfile: (input: UpdateProfileInput) => Promise<void>;
  onChangePassword: (currentPassword: string | undefined, newPassword: string) => Promise<void>;
  onDeleteAccount: (password: string) => Promise<void>;
  onCancelAccountDeletion: () => Promise<void>;
  tags: WorkspaceTag[];
  onCreateTag: (input: { name: string; color?: string }) => Promise<void>;
  onUpdateTag: (id: string, input: { name?: string; color?: string }) => Promise<void>;
  onDeleteTag: (id: string) => Promise<void>;
}

const tabs: { id: SettingsTab; label: string; icon: LucideIcon }[] = [
  { id: 'account', label: 'Account', icon: UserRound },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'tags', label: 'Tags', icon: TagIcon },
  { id: 'sync', label: 'Library & Sync', icon: RefreshCw },
  { id: 'about', label: 'About Arcivo', icon: Info },
];

const tagPalette = ['#96B49E', '#FF847C', '#E84A5F', '#FFCEAB', '#7B9F86', '#6C999C', '#B57A4C'];

export function SettingsWindow({
  user,
  theme,
  compact,
  tabRequest,
  counts,
  onThemeChange,
  onLogout,
  onRefresh,
  onOpenFinder,
  onNewSave,
  accent,
  preferences,
  onPreferencesChange,
  wallpaper,
  customWallpaper,
  onAccentChange,
  onWallpaperChange,
  onCustomWallpaperChange,
  onUpdateProfile,
  onChangePassword,
  onDeleteAccount,
  onCancelAccountDeletion,
  tags,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
}: SettingsWindowProps) {
  const [tab, setTab] = useState<SettingsTab>(tabRequest?.tab ?? 'account');
  const { downloadAndShow, showInstructions } = useExtensionInstall();
  const contentRef = useRef<HTMLDivElement>(null);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(tagPalette[0]);
  const [tagBusy, setTagBusy] = useState<string | null>(null);
  const [tagMessage, setTagMessage] = useState('');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editTagName, setEditTagName] = useState('');
  const [editTagColor, setEditTagColor] = useState(tagPalette[0]);
  useEffect(() => {
    if (tabRequest) setTab(tabRequest.tab);
  }, [tabRequest]);
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [tab]);
  const submitCreateTag = async () => {
    const tagName = newTagName.trim();
    if (!tagName || tagBusy) return;
    setTagBusy('new');
    setTagMessage('');
    try {
      await onCreateTag({ name: tagName, color: newTagColor });
      setNewTagName('');
      setNewTagColor(tagPalette[0]);
      setTagMessage('Tag created');
    } catch (error) {
      setTagMessage(error instanceof Error ? error.message : 'Could not create tag');
    } finally {
      setTagBusy(null);
    }
  };

  const startEditTag = (tag: WorkspaceTag) => {
    setEditingTagId(tag.id);
    setEditTagName(tag.name);
    setEditTagColor(tag.color);
    setTagMessage('');
  };

  const submitEditTag = async () => {
    if (!editingTagId || !editTagName.trim() || tagBusy) return;
    setTagBusy(editingTagId);
    setTagMessage('');
    try {
      await onUpdateTag(editingTagId, { name: editTagName.trim(), color: editTagColor });
      setEditingTagId(null);
      setTagMessage('Tag updated');
    } catch (error) {
      setTagMessage(error instanceof Error ? error.message : 'Could not update tag');
    } finally {
      setTagBusy(null);
    }
  };

  const removeTag = async (tag: WorkspaceTag) => {
    if (tagBusy) return;
    setTagBusy(tag.id);
    setTagMessage('');
    try {
      await onDeleteTag(tag.id);
      if (editingTagId === tag.id) setEditingTagId(null);
      setTagMessage('Tag moved to the Recycle Bin');
    } catch (error) {
      setTagMessage(error instanceof Error ? error.message : 'Could not delete tag');
    } finally {
      setTagBusy(null);
    }
  };

  return (
    <div className={`arcivo-settings-layout flex min-h-0 flex-1 select-text ${compact ? 'flex-col' : 'flex-row'}`}>
      <div
        className={`arcivo-settings-nav shrink-0 border-app-border/10 bg-app-panel/30 ${
          compact ? 'flex gap-1 overflow-x-auto border-b px-2 py-1.5' : 'w-[176px] border-r p-2'
        }`}>
        {!compact && (
          <div className="arcivo-settings-brand mb-3 flex items-center gap-2 px-2 py-1">
            <AppIcon name="settings" size={28} />
            <span className="text-sm font-semibold text-app-text">Settings</span>
          </div>
        )}
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`arcivo-settings-tab flex items-center gap-2 rounded-lg px-2 py-[6px] text-[11.5px] font-medium transition-colors ${
                compact ? 'shrink-0' : 'w-full'
              } ${
                active
                  ? 'bg-app-accent/12 text-app-accent'
                  : 'text-app-muted hover:bg-app-hover/5 hover:text-app-text'
              }`}>
              {item.id === 'about' ? <ArcivoLogo size={19} /> : <SymbolIcon icon={Icon} />}
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div ref={contentRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-app-bg/60 p-4">
        <h2 className="mb-3 text-lg font-semibold tracking-tight text-app-text">{tabs.find(item => item.id === tab)?.label}</h2>
          <div className="space-y-3" hidden={tab !== 'account'}>
            <ProfileSettings
              user={user}
              onUpdateProfile={onUpdateProfile}
              onChangePassword={onChangePassword}
              onDeleteAccount={onDeleteAccount}
              onCancelAccountDeletion={onCancelAccountDeletion}
            />

            <Panel>
              <SectionTitle icon={Layers} title="Your archive" />
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Stat label="Saves" value={counts.resources} />
                <Stat label="Folders" value={counts.folders} />
                <Stat label="Liked" value={counts.favorites} />
                <Stat label="Notes" value={counts.notes} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenFinder({ type: 'smart', id: 'all' })}
                  className="rounded-lg bg-app-text px-2.5 py-1.5 text-[10.5px] font-semibold text-app-bg transition-transform hover:-translate-y-0.5">
                  Open Finder
                </button>
                <button
                  type="button"
                  onClick={onNewSave}
                  className="rounded-lg border border-app-border/15 px-2.5 py-1.5 text-[10.5px] font-semibold text-app-text transition-colors hover:bg-app-hover/5">
                  New Save
                </button>
              </div>
            </Panel>

            <Panel>
              <SectionTitle icon={LogOut} title="Session" />
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-app-muted">
                Signing out clears this device session. Your archive stays synced to your account.
              </p>
              <button
                type="button"
                onClick={onLogout}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-brand-berry-500/30 bg-brand-berry-500/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-app-danger transition-colors hover:bg-brand-berry-500/15">
                <LogOut className="h-3 w-3" />
                Log out
              </button>
            </Panel>
          </div>
        {tab === 'appearance' && (
          <AppearanceSettings theme={theme} accent={accent} preferences={preferences} wallpaper={wallpaper}
            customWallpaper={customWallpaper} onThemeChange={onThemeChange} onAccentChange={onAccentChange}
            onWallpaperChange={onWallpaperChange} onCustomWallpaperChange={onCustomWallpaperChange}
            onPreferencesChange={onPreferencesChange} />
        )}

        {tab === 'tags' && (
          <div className="space-y-3">
            <Panel>
              <SectionTitle icon={TagIcon} title="Create a tag" />
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-app-muted">
                Tags group saves across folders. Names are stored lowercase and match smart filters.
              </p>
              <form
                className="mt-2.5 flex flex-wrap items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitCreateTag();
                }}>
                <input
                  value={newTagName}
                  onChange={(event) => setNewTagName(event.target.value)}
                  placeholder="Tag name"
                  aria-label="New tag name"
                  maxLength={30}
                  className="min-w-[140px] flex-1 rounded-lg border border-app-border/15 bg-app-card/60 px-2.5 py-2 text-[11px] text-app-text outline-none focus:border-app-accent/50"
                />
                <div className="flex items-center gap-1" aria-label="Tag color">
                  {tagPalette.map((color) => (
                    <button
                      key={color}
                      type="button"
                      aria-label={`Use color ${color}`}
                      aria-pressed={newTagColor === color}
                      onClick={() => setNewTagColor(color)}
                      style={{ backgroundColor: color }}
                      className={`h-5 w-5 rounded-full border transition-transform ${
                        newTagColor === color
                          ? 'scale-110 border-app-text ring-2 ring-app-accent/30'
                          : 'border-app-border/20'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={!newTagName.trim() || tagBusy === 'new'}
                  className="inline-flex items-center gap-1 rounded-lg arcivo-primary px-2.5 py-1.5 text-[10.5px] font-semibold">
                  <Plus className="h-3 w-3" />
                  {tagBusy === 'new' ? 'Adding…' : 'Add tag'}
                </button>
              </form>
              {tagMessage && (
                <p role="status" className="mt-2 text-[10px] font-medium text-app-muted">
                  {tagMessage}
                </p>
              )}
            </Panel>

            <Panel>
              <SectionTitle icon={TagIcon} title={`Your tags (${tags.length})`} />
              {tags.length === 0 ? (
                <p className="mt-2 text-[10.5px] text-app-muted">
                  No tags yet. Add one above or attach tags when you save a page.
                </p>
              ) : (
                <div className="mt-2.5 space-y-1.5">
                  {tags.map((tag) => {
                    const editing = editingTagId === tag.id;
                    return (
                      <div
                        key={tag.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-app-border/10 bg-app-panel/40 px-2.5 py-2">
                        {editing ? (
                          <>
                            <div className="flex min-w-[140px] flex-1 items-center gap-2">
                              <span
                                className="h-3 w-3 shrink-0 rounded-full"
                                style={{ backgroundColor: editTagColor }}
                              />
                              <input
                                autoFocus
                                value={editTagName}
                                onChange={(event) => setEditTagName(event.target.value)}
                                maxLength={30}
                                aria-label={`Rename tag ${tag.name}`}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    void submitEditTag();
                                  }
                                  if (event.key === 'Escape') setEditingTagId(null);
                                }}
                                className="min-w-0 flex-1 rounded-md border border-app-border/15 bg-app-card/70 px-2 py-1 text-[11px] text-app-text outline-none focus:border-app-accent/50"
                              />
                            </div>
                            <div className="flex items-center gap-1">
                              {tagPalette.map((color) => (
                                <button
                                  key={color}
                                  type="button"
                                  aria-label={`Use color ${color}`}
                                  aria-pressed={editTagColor === color}
                                  onClick={() => setEditTagColor(color)}
                                  style={{ backgroundColor: color }}
                                  className={`h-4 w-4 rounded-full border ${
                                    editTagColor === color
                                      ? 'border-app-text ring-2 ring-app-accent/30'
                                      : 'border-app-border/20'
                                  }`}
                                />
                              ))}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={tagBusy === tag.id || !editTagName.trim()}
                                onClick={() => void submitEditTag()}
                                aria-label={`Save tag ${tag.name}`}
                                className="arcivo-primary rounded-md p-1.5">
                                <Check className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTagId(null)}
                                aria-label="Cancel editing tag"
                                className="rounded-md border border-app-border/15 p-1.5 text-app-muted">
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{ backgroundColor: tag.color }}
                            />
                            <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-app-text">
                              {tag.name}
                            </span>
                            <span className="rounded-full bg-app-accent/10 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-app-accent">
                              {tag.count} {tag.count === 1 ? 'save' : 'saves'}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditTag(tag)}
                              aria-label={`Edit tag ${tag.name}`}
                              className="rounded-md p-1 text-app-subtle transition-colors hover:bg-app-hover/10 hover:text-app-text">
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={tagBusy === tag.id}
                              onClick={() => void removeTag(tag)}
                              aria-label={`Delete tag ${tag.name}`}
                              className="rounded-md p-1 text-app-subtle transition-colors hover:bg-brand-berry-500/10 hover:text-app-danger disabled:opacity-40">
                              {tagBusy === tag.id ? (
                                <RefreshCw className="h-3 w-3 animate-spin" />
                              ) : (
                                <Trash2 className="h-3 w-3" />
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
          </div>
        )}

        {tab === 'sync' && (
          <div className="space-y-3">
            <Panel>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-sage-500/15 text-brand-sage-700 dark:text-brand-sage-300">
                  <Chrome className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[12px] font-bold text-app-text">Chrome extension</h3>
                  <p className="text-[10px] text-app-muted">Save pages, links and selections from your browser</p>
                </div>
                <span className="flex items-center gap-1 rounded-full bg-brand-sage-500/15 px-2 py-0.5 text-[9px] font-semibold text-brand-sage-700 dark:text-brand-sage-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-sage-500" />
                  v2.0 · MV3
                </span>
              </div>
              <p className="mt-2.5 text-[10.5px] leading-relaxed text-app-muted">
                The Arcivo companion extension lives in your Chrome toolbar. One click saves the page you&apos;re
                reading with a live preview, folder, tags, collections and an optional note — then syncs straight
                to this archive. It also works offline and queues saves until you&apos;re back online.
              </p>
              <ol className="mt-3 space-y-1.5 rounded-xl border border-app-border/10 bg-app-card/45 p-2.5 text-[10px] leading-relaxed text-app-muted">
                <li className="flex gap-2">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-app-accent/12 text-[8.5px] font-bold text-app-accent">1</span>
                  <span>
                    Download and unzip{' '}
                    <code className="rounded bg-app-bg/70 px-1 font-mono text-[9.5px] text-app-text">arcivo-extension.zip</code>.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-app-accent/12 text-[8.5px] font-bold text-app-accent">2</span>
                  <span>
                    Open{' '}
                    <code className="rounded bg-app-bg/70 px-1 font-mono text-[9.5px] text-app-text">chrome://extensions</code>{' '}
                    and turn on <strong className="font-semibold text-app-text">Developer mode</strong>.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-app-accent/12 text-[8.5px] font-bold text-app-accent">3</span>
                  <span>
                    Click <strong className="font-semibold text-app-text">Load unpacked</strong>, choose the extracted{' '}
                    <code className="rounded bg-app-bg/70 px-1 font-mono text-[9.5px] text-app-text">arcivo-extension</code>{' '}
                    folder, pin Arcivo and sign in with your account.
                  </span>
                </li>
              </ol>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={downloadAndShow}
                  className="inline-flex items-center gap-1.5 rounded-lg arcivo-primary px-2.5 py-1.5 text-[10.5px] font-semibold transition-transform hover:-translate-y-0.5">
                  <Download className="h-3 w-3" />
                  Download extension
                </button>
                <button
                  type="button"
                  onClick={() => showInstructions({ downloaded: false })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-app-border/15 px-2.5 py-1.5 text-[10.5px] font-semibold text-app-text transition-colors hover:bg-app-hover/5">
                  <Puzzle className="h-3 w-3" />
                  Install instructions
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-app-border/15 px-2.5 py-1.5 text-[10.5px] font-semibold text-app-text transition-colors hover:bg-app-hover/5">
                  <RefreshCw className="h-3 w-3" />
                  Sync now
                </button>
              </div>
            </Panel>

            <Panel>
              <SectionTitle icon={Layers} title="What syncs" />
              <div className="mt-2.5 space-y-1.5">
                <SyncRow icon={Layers} label="Saved pages & reader snapshots" count={counts.resources} />
                <SyncRow icon={FolderIcon} label="Folders and categories" count={counts.folders} />
                <SyncRow icon={Star} label="Liked saves" count={counts.favorites} />
                <SyncRow icon={StickyNote} label="Notes" count={counts.notes} />
              </div>
            </Panel>

            <Panel>
              <SectionTitle icon={RefreshCw} title="Connection" />
              <p className="mt-1.5 font-mono text-[10px] text-app-subtle">Arcivo sync service · v1</p>
              <p className="mt-1 text-[10px] text-app-muted">
                Active session for {user?.email ?? (user?.username && '@' + user.username) ?? 'this account'}.
              </p>
            </Panel>
          </div>
        )}

        {tab === 'about' && (
          <div className="space-y-3">
            <Panel className="text-center">
              <ArcivoLogo size={56} className="mx-auto" />
              <h3 className="mt-3 text-base font-extrabold tracking-tight text-app-text">Arcivo Desktop</h3>
              <p className="mt-1 text-[10.5px] leading-relaxed text-app-muted">
                A home for everything worth keeping — archived from the web, organized like a desktop.
              </p>
              <div className="mt-2 flex items-center justify-center gap-2 text-[9.5px] font-medium text-app-subtle">
                <span>Version 2.0</span>
                <span>·</span>
                <span>Finder build</span>
              </div>
            </Panel>

            <Panel>
              <SectionTitle icon={Sparkles} title="Keyboard shortcuts" />
              <div className="mt-2 space-y-1">
                <ShortcutRow keys={spotlightShortcutLabel} label="Spotlight search" />
                <ShortcutRow keys={workspaceShortcuts.newSave.label} label="New save" />
                <ShortcutRow keys={settingsShortcutLabel} label="Settings" />
                <ShortcutRow keys={workspaceShortcuts.closeWindow.label} label="Close active Arcivo window" />
                <ShortcutRow keys="esc" label="Close Spotlight or Quick Look" />
              </div>
            </Panel>

            <Panel>
              <SectionTitle icon={Layers} title="Credits" />
              <div className="mt-3"><CreatorCredit /></div>
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-app-border/10 bg-app-panel/50 px-2.5 py-1.5">
      <p className="text-base font-extrabold tabular-nums text-app-text">{value}</p>
      <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-app-subtle">{label}</p>
    </div>
  );
}

function SyncRow({ icon: Icon, label, count }: { icon: LucideIcon; label: string; count: number }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-app-border/10 bg-app-panel/40 px-2.5 py-1.5">
      <SymbolIcon icon={Icon} size={16} />
      <span className="min-w-0 flex-1 truncate text-[10.5px] font-medium text-app-text">{label}</span>
      <span className="rounded-full bg-brand-sage-500/15 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-brand-sage-700 dark:text-brand-sage-300">
        {count}
      </span>
    </div>
  );
}

function ShortcutRow({ keys, label }: { keys: string; label: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg px-1 py-1 text-[10.5px]">
      <span className="text-app-muted">{label}</span>
      <kbd className="rounded border border-app-border/15 bg-app-panel/60 px-1.5 py-0.5 text-[9px] font-semibold text-app-text">
        {keys}
      </kbd>
    </div>
  );
}
