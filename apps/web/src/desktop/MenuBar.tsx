import { SymbolIcon } from './SymbolIcon';
import { ArcivoLogo } from '../components/ArcivoLogo';
import { AppIcon } from './AppIcon';
import { SetOverview } from './WindowOverview';
import { type IconName } from './AppIcon';
import { settingsShortcutLabel, spotlightShortcutLabel, workspaceShortcuts } from './shortcuts';
import { appNames, MENUBAR_HEIGHT } from './types';
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  ChevronDown,
  Chrome,
  Trash2,
  LayoutGrid,
  Clock,
  Folder as FolderIcon,
  Layers,
  FolderPlus,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Star,
  StickyNote,
  Sun,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WorkspaceFolder } from '../data/workspace';
import type { DesktopApp, FinderLocation } from './types';
import { useExtensionInstall } from '../components/ExtensionInstall';

type MenuId = 'arcivo' | 'file' | 'go' | 'account';

interface MenuBarUser {
  fullName: string;
  email: string | null;
  username?: string | null;
  avatarUrl?: string | null;
}

interface MenuBarProps {
  activeApp: DesktopApp | null;
  activeTitle: string;
  compact: boolean;
  badge: number;
  center: boolean;
  toggleCenter: () => void;
  isDark: boolean;
  folders: WorkspaceFolder[];
  user: MenuBarUser | null;
  resourceCount: number;
  onOpenFinder: (location?: FinderLocation) => void;
  onOpenNotes: () => void;
  onNewSave: () => void;
  onOpenBin: () => void;
  onNewFolder: () => void;
  onSettings: () => void;
  onOpenAccount: () => void;
  onToggleTheme: () => void;
  onLogout: () => void;
  onCloseActive: () => void;
  onRefresh: () => void;
  onSpotlight: () => void;
  onAbout: () => void;
}

function initialsOf(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function accountHandle(user: MenuBarUser | null): string {
  return user?.email ?? (user?.username ? `@${user.username}` : 'Arcivo account');
}

function UserAvatar({ user, size = 26 }: { user: MenuBarUser | null; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-brand-berry-500 to-brand-coral-400 text-app-on-accent shadow-sm ring-1 ring-white/30"
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.36)) }}>
      {user?.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="font-bold leading-none">{initialsOf(user?.fullName ?? 'Arcivo')}</span>
      )}
    </span>
  );
}

export function MenuBar({
  badge, center, toggleCenter,
  activeApp,
  activeTitle,
  compact,
  isDark,
  folders,
  user,
  resourceCount,
  onOpenFinder,
  onOpenNotes,
  onNewSave,
  onOpenBin,
  onNewFolder,
  onSettings,
  onOpenAccount,
  onToggleTheme,
  onLogout,
  onCloseActive,
  onRefresh,
  onSpotlight,
  onAbout,
}: MenuBarProps) {
  const setOverview = useContext(SetOverview);
  const { downloadAndShow } = useExtensionInstall();
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);
  const [now, setNow] = useState(() => new Date());
  const navRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 20000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const handlePointer = (event: PointerEvent) => {
      if (
        !navRef.current?.contains(event.target as Node) &&
        !accountRef.current?.contains(event.target as Node)
      ) setOpenMenu(null);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  const run = (action: () => void) => {
    setOpenMenu(null);
    action();
  };

  const appLabel = activeApp ? appNames[activeApp] : 'Desktop';
  const dateLabel = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timeLabel = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  return (
    <header
      style={{ height: MENUBAR_HEIGHT }}
      className="desktop-menubar absolute inset-x-0 top-0 z-[60] flex items-center gap-2 px-2.5 text-app-text sm:px-3">
      <div ref={navRef} className="flex min-w-0 items-center gap-1">
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((current) => (current === 'arcivo' ? null : 'arcivo'))}
            aria-label="Arcivo menu"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'arcivo'}
            className={`group flex h-8 items-center gap-2 rounded-xl pl-1 pr-2 transition-all ${
              openMenu === 'arcivo'
                ? 'bg-app-card/75 text-app-text shadow-sm ring-1 ring-app-border/12'
                : 'hover:bg-app-card/55'
            }`}>
            <ArcivoLogo size={22} />
            <span className="text-[12.5px] font-extrabold tracking-tight">Arcivo</span>
            <ChevronDown
              className={`h-3 w-3 text-app-subtle transition-transform duration-150 ${
                openMenu === 'arcivo' ? 'rotate-180 text-app-accent' : 'group-hover:text-app-text'
              }`}
            />
          </button>

          {openMenu === 'arcivo' && (
            <div
              role="menu"
              aria-label="Arcivo"
              className="arcivo-menu absolute left-0 top-[calc(100%+8px)] w-[252px] overflow-hidden rounded-2xl border border-app-border/12 bg-app-panel/95 p-1.5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-2.5 rounded-xl bg-app-card/55 px-2.5 py-2">
                <ArcivoLogo size={32} />
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-bold leading-tight text-app-text">
                    {user?.fullName ?? 'Arcivo'}
                  </p>
                  <p className="mt-0.5 truncate text-[9.5px] font-medium text-app-subtle">
                    {resourceCount} {resourceCount === 1 ? 'save' : 'saves'} · {folders.length}{' '}
                    {folders.length === 1 ? 'folder' : 'folders'}
                  </p>
                </div>
              </div>
              <MenuDivider />
              <MenuItem
                icon={Plus}
                appIcon="new-save"
                label="New Save"
                shortcut={workspaceShortcuts.newSave.label}
                onClick={() => run(onNewSave)}
              />
              <MenuItem icon={Trash2} label="Recycle Bin" onClick={() => run(onOpenBin)} />
              <MenuItem icon={Layers} appIcon="arcivo" label="About Arcivo" onClick={() => run(onAbout)} />
              <MenuItem icon={Chrome} label="Get Chrome Extension" onClick={() => run(downloadAndShow)} />
              <MenuDivider />
              <MenuItem
                icon={Settings}
                appIcon="settings"
                label="Settings…"
                shortcut={settingsShortcutLabel}
                onClick={() => run(onSettings)}
              />
              <MenuItem
                icon={Search}
                appIcon="spotlight"
                label="Spotlight"
                shortcut={spotlightShortcutLabel}
                onClick={() => run(onSpotlight)}
              />
              <MenuDivider />
              <MenuItem icon={LogOut} label="Log Out" danger onClick={() => run(onLogout)} />
            </div>
          )}
        </div>

        {!compact && (
          <>
            <span className="mx-0.5 h-4 w-px bg-app-border/15" />
            <MenuTrigger
              label="File"
              open={openMenu === 'file'}
              onToggle={() => setOpenMenu((current) => (current === 'file' ? null : 'file'))}>
              <MenuItem icon={Plus} appIcon="new-save" label="New Save" shortcut={workspaceShortcuts.newSave.label} onClick={() => run(onNewSave)} />
              <MenuItem icon={FolderPlus} label="New Folder…" onClick={() => run(onNewFolder)} />
              <MenuItem
                icon={Search}
                appIcon="spotlight"
                label="Spotlight Search"
                shortcut={spotlightShortcutLabel}
                onClick={() => run(onSpotlight)}
              />
              <MenuDivider />
              <MenuItem icon={FolderIcon} appIcon="finder" label="Show Finder" onClick={() => run(() => onOpenFinder())} />
              <MenuItem
                icon={Settings}
                appIcon="settings"
                label="Settings…"
                shortcut={settingsShortcutLabel}
                onClick={() => run(onSettings)}
              />
              <MenuDivider />
              <MenuItem
                icon={X}
                label="Close Window"
                shortcut={workspaceShortcuts.closeWindow.label}
                onClick={() => run(onCloseActive)}
              />
            </MenuTrigger>

            <MenuTrigger
              label="Go"
              open={openMenu === 'go'}
              onToggle={() => setOpenMenu((current) => (current === 'go' ? null : 'go'))}>
              <MenuItem
                icon={Layers}
                appIcon="finder"
                label="All Saves"
                onClick={() => run(() => onOpenFinder({ type: 'smart', id: 'all' }))}
              />
              <MenuItem
                icon={Star}
                appIcon="liked"
                label="Liked"
                onClick={() => run(() => onOpenFinder({ type: 'smart', id: 'liked' }))}
              />
              <MenuItem
                icon={Clock}
                appIcon="recent"
                label="Recent"
                onClick={() => run(() => onOpenFinder({ type: 'smart', id: 'recent' }))}
              />
              <MenuItem
                icon={StickyNote}
                appIcon="notes"
                label="Notes App"
                onClick={() => run(onOpenNotes)}
              />
              {folders.length > 0 && <MenuDivider />}
              {folders.slice(0, 7).map((folder) => (
                <MenuItem
                  key={folder.id}
                  icon={FolderIcon}
                  folderId={folder.id}
                  iconColor={folder.color}
                  label={folder.name}
                  onClick={() => run(() => onOpenFinder({ type: 'folder', id: folder.id }))}
                />
              ))}
            </MenuTrigger>
          </>
        )}

        {!compact && (
          <div className="ml-1 hidden min-w-0 items-center gap-1.5 rounded-lg border border-app-border/10 bg-app-card/40 px-2.5 py-1.5 text-[11px] md:flex">
            {activeApp ? (
              <AppIcon name={activeApp} size={15} />
            ) : (
              <LayoutGrid className="h-3.5 w-3.5 text-app-subtle" />
            )}
            <span className="shrink-0 font-semibold text-app-text">{appLabel}</span>
            {activeTitle && activeTitle !== appLabel && (
              <>
                <span className="h-1 w-1 shrink-0 rounded-full bg-app-border/40" />
                <span className="max-w-[130px] truncate text-app-muted">{activeTitle}</span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => { setOpenMenu(null); setOverview(true); }}
          aria-label="Show all windows"
          title="Show all windows · F3 or Option/Alt + scroll up"
          className="hidden h-8 w-8 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-card/60 hover:text-app-text sm:flex">
          <LayoutGrid size={15} />
        </button>

        <button
          type="button"
          onClick={downloadAndShow}
          aria-label="Download the Arcivo Chrome extension"
          title="Get the Arcivo Chrome extension"
          className="group flex h-8 items-center gap-1.5 rounded-lg px-2 text-app-muted transition-colors hover:bg-app-card/60 hover:text-app-text">
          <Chrome className="h-3.5 w-3.5" />
          <span className="hidden text-[10.5px] font-semibold lg:inline">Get extension</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          aria-label={`Sync archive · ${resourceCount} saves`}
          title={`${resourceCount} saves synced`}
          className="group flex h-8 items-center gap-1.5 rounded-lg px-2 text-app-muted transition-colors hover:bg-app-card/60 hover:text-app-text">
          <RefreshCw className="h-3.5 w-3.5 transition-transform duration-500 group-hover:rotate-180" />
          <span className="hidden text-[10.5px] font-semibold md:inline">Synced</span>
          <span className="h-1.5 w-1.5 rounded-full bg-brand-sage-500 shadow-[0_0_0_3px_rgb(150_180_158_/_0.18)]" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-card/60 hover:text-app-text">
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <span className="mx-1 hidden h-5 w-px bg-app-border/15 sm:block" />

        <button
          type="button"
          aria-expanded={center}
          aria-haspopup="dialog"
          aria-label={`Notification Center, ${badge} unread`}
          title="Notification Center"
          onClick={() => { setOpenMenu(null); toggleCenter(); }}
          className="flex h-8 items-center gap-2 rounded-lg px-2 text-app-muted transition-colors hover:bg-app-card/60 hover:text-app-text aria-expanded:bg-app-card/75 aria-expanded:text-app-text">
          <span className="relative flex items-center">
            <Bell className="h-3.5 w-3.5" />
            {badge > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-brand-berry-500 px-0.5 text-[8px] font-bold leading-none text-white ring-2 ring-app-panel">
                {badge > 9 ? '9+' : badge}
              </span>
            )}
          </span>
          <span className="hidden items-center gap-1.5 whitespace-nowrap text-[10.5px] font-semibold sm:flex">
            <span className="hidden text-app-muted lg:inline">{dateLabel}</span>
            <span className="hidden h-1 w-1 rounded-full bg-app-border/40 lg:inline" />
            <span className="tabular-nums text-app-text">{timeLabel}</span>
          </span>
          <span className="hidden text-[10.5px] font-semibold tabular-nums text-app-muted min-[400px]:inline sm:hidden">
            {timeLabel}
          </span>
        </button>

        <div ref={accountRef} className="relative ml-1">
          <button
            type="button"
            onClick={() => setOpenMenu((current) => (current === 'account' ? null : 'account'))}
            aria-label="Open account"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'account'}
            className={`flex h-8 items-center gap-1.5 rounded-full border p-0.5 transition-all xl:pr-2 ${
              openMenu === 'account'
                ? 'border-app-accent/30 bg-app-card/75 shadow-sm'
                : 'border-app-border/12 bg-app-card/40 hover:border-app-border/20 hover:bg-app-card/70'
            }`}>
            <UserAvatar user={user} size={26} />
            <span className="hidden max-w-[110px] truncate text-[11px] font-semibold text-app-text xl:inline">
              {user?.fullName ?? 'Account'}
            </span>
            <ChevronDown
              className={`hidden h-3 w-3 text-app-subtle transition-transform duration-150 xl:block ${
                openMenu === 'account' ? 'rotate-180 text-app-accent' : ''
              }`}
            />
          </button>

          {openMenu === 'account' && (
            <div
              role="menu"
              aria-label="Account"
              className="arcivo-menu absolute right-0 top-[calc(100%+8px)] z-[70] w-[268px] overflow-hidden rounded-2xl border border-app-border/12 bg-app-panel/95 p-1.5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-2.5 rounded-xl bg-app-card/55 px-2.5 py-2.5">
                <UserAvatar user={user} size={34} />
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-bold leading-tight text-app-text">
                    {user?.fullName ?? 'Arcivo'}
                  </p>
                  <p className="mt-0.5 truncate text-[9.5px] font-medium text-app-subtle">
                    {accountHandle(user)}
                  </p>
                </div>
              </div>
              <MenuDivider />
              <MenuItem
                icon={Settings}
                appIcon="settings"
                label="Profile & Settings…"
                onClick={() => run(onOpenAccount)}
              />
              <MenuItem
                icon={Search}
                appIcon="spotlight"
                label="Spotlight Search"
                shortcut={spotlightShortcutLabel}
                onClick={() => run(onSpotlight)}
              />
              <MenuDivider />
              <MenuItem icon={LogOut} label="Log Out" danger onClick={() => run(onLogout)} />
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function MenuTrigger({
  label,
  open,
  onToggle,
  children,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`h-8 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
          open
            ? 'bg-app-card/75 text-app-text shadow-sm ring-1 ring-app-border/12'
            : 'text-app-muted hover:bg-app-card/55 hover:text-app-text'
        }`}>
        {label}
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className="arcivo-menu absolute left-0 top-[calc(100%+8px)] min-w-[240px] rounded-2xl border border-app-border/12 bg-app-panel/95 p-1.5 shadow-2xl backdrop-blur-xl">
          {children}
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon: Icon,
  appIcon,
  label,
  shortcut,
  folderId,
  iconColor,
  danger,
  onClick,
}: {
  icon: LucideIcon;
  appIcon?: IconName | 'arcivo';
  label: string;
  shortcut?: string;
  folderId?: string;
  iconColor?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-[6px] text-left text-[12px] font-medium transition-colors ${
        danger
          ? 'text-app-danger hover:bg-brand-berry-500/10'
          : 'text-app-text hover:bg-app-accent/10 hover:text-app-accent'
      }`}>
      {appIcon === 'arcivo' ? (
        <ArcivoLogo size={20} />
      ) : (
        <SymbolIcon folderId={folderId} icon={Icon} app={appIcon} color={iconColor} />
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut && (
        <span className="shrink-0 rounded-md border border-app-border/10 bg-app-card/55 px-1.5 py-0.5 text-[9.5px] font-semibold text-app-subtle">
          {shortcut}
        </span>
      )}
    </button>
  );
}

function MenuDivider() {
  return <div className="mx-1 my-1.5 h-px bg-app-border/10" />;
}
