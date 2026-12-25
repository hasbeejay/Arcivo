import { SymbolIcon } from './SymbolIcon';
import { ArcivoLogo } from '../components/ArcivoLogo';
import { SetOverview } from './WindowOverview';
import { type IconName } from './AppIcon';
import { workspaceShortcuts } from './shortcuts';
import { appNames } from './types';
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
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

type MenuId = 'arcivo' | 'file' | 'go' | 'account';

interface MenuBarProps {
  activeApp: DesktopApp | null;
  activeTitle: string;
  compact: boolean;
  badge: number;
  center: boolean;
  toggleCenter: () => void;
  isDark: boolean;
  folders: WorkspaceFolder[];
  user: { fullName: string; email: string | null; username?: string | null; avatarUrl?: string | null } | null;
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

  return (
    <header className="glass-panel absolute inset-x-0 top-0 z-[60] flex h-[30px] items-center gap-1 border-x-0 border-t-0 px-2 text-app-text shadow-sm">
      <div ref={navRef} className="flex min-w-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => setOpenMenu((current) => (current === 'arcivo' ? null : 'arcivo'))}
          aria-label="Arcivo menu"
          aria-expanded={openMenu === 'arcivo'}
          className={`flex h-[22px] items-center gap-1.5 rounded-md px-1.5 transition-colors ${
            openMenu === 'arcivo' ? 'bg-app-accent/15' : 'hover:bg-app-hover/10'
          }`}>
          <ArcivoLogo size={18} />
          <span className="text-[11.5px] font-extrabold tracking-tight">Arcivo</span>
        </button>

        <span className="mx-1 hidden h-3 w-px bg-app-border/15 sm:block" />

        <span className="hidden truncate text-[11.5px] font-bold text-app-text sm:block">
          {appLabel}
        </span>

        {!compact && (
          <>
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
                shortcut="⌘K"
                onClick={() => run(onSpotlight)}
              />
              <MenuDivider />
              <MenuItem icon={FolderIcon} appIcon="finder" label="Show Finder" onClick={() => run(() => onOpenFinder())} />
              <MenuItem
                icon={Settings}
                appIcon="settings"
                label="Settings…"
                shortcut="⌘,"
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

        {openMenu === 'arcivo' && (
          <div className="absolute left-2 top-[31px] min-w-[212px] rounded-xl border border-app-border/12 bg-app-panel p-1 shadow-2xl">
            <div className="px-2.5 pb-1.5 pt-1">
              <p className="text-[11px] font-bold text-app-text">{user?.fullName ?? 'Arcivo'}</p>
              <p className="truncate text-[9.5px] text-app-subtle">{user?.email ?? (user?.username && '@' + user.username) ?? 'Arcivo desktop'}</p>
            </div>
            <MenuDivider />
            {compact && <MenuItem icon={FolderPlus} label="New Folder…" onClick={() => run(onNewFolder)} />}
            <MenuItem icon={Trash2} label="Recycle Bin" onClick={() => run(onOpenBin)} />
            <MenuItem icon={Layers} appIcon="arcivo" label="About Arcivo" onClick={() => run(onAbout)} />
            <MenuItem icon={Settings} appIcon="settings" label="Settings…" shortcut="⌘," onClick={() => run(onSettings)} />
            <MenuItem icon={Search} appIcon="spotlight" label="Spotlight" shortcut="⌘K" onClick={() => run(onSpotlight)} />
            <MenuDivider />
            <MenuItem icon={LogOut} label="Log Out" onClick={() => run(onLogout)} />
          </div>
        )}
      </div>

      {compact && (
        <span className="ml-1 min-w-0 flex-1 truncate text-[10.5px] font-medium text-app-subtle">
          {activeTitle}
        </span>
      )}

      <div className="ml-auto flex items-center gap-0.5">
        <button type="button" onClick={() => { setOpenMenu(null); setOverview(true); }}
          aria-label="Show all windows" title="Show all windows · F3 or Option/Alt + scroll up"
          className="flex h-[22px] w-[24px] items-center justify-center rounded-md text-app-muted hover:bg-app-hover/10 hover:text-app-text">
          <LayoutGrid size={14}/>
        </button>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Sync archive"
          title={`${resourceCount} saves synced`}
          className="flex h-[22px] items-center gap-1 rounded-md px-1.5 text-app-muted transition-colors hover:bg-app-hover/10 hover:text-app-text">
          <RefreshCw className="h-3 w-3" />
          <span className={`text-[10px] font-semibold ${compact ? 'hidden' : 'hidden md:inline'}`}>
            Synced
          </span>
          <span className="h-1 w-1 rounded-full bg-brand-sage-500" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-[22px] w-[22px] items-center justify-center rounded-md text-app-muted transition-colors hover:bg-app-hover/10 hover:text-app-text">
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <span className="mx-1 h-3 w-px bg-app-border/15" />

        <button type="button" aria-expanded={center} aria-label={`Notification Center, ${badge} unread`} onClick={() => {setOpenMenu(null);toggleCenter()}} className="flex items-center gap-1.5 rounded-md px-1 py-1 hover:bg-app-hover/10 aria-expanded:bg-app-hover/10">
          <span className="relative"><Bell size={13}/>{badge>0&&<span className="absolute -right-1 -top-1 size-2 rounded-full bg-rose-500"/>}</span>
        <span className="hidden items-center gap-1.5 text-[10px] font-semibold text-app-muted sm:flex">
          <span>{now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
          <span className="tabular-nums">
            {now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
          </span>
        </span>
        <span className="text-[10px] font-semibold tabular-nums text-app-muted sm:hidden">
          {now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
        </span>

        </button>
        <div ref={accountRef} className="relative ml-1">
        <button
          type="button"
          onClick={() => setOpenMenu((current) => (current === 'account' ? null : 'account'))}
          aria-label="Open account"
          aria-expanded={openMenu === 'account'}
          className="ml-1 flex h-[22px] w-[22px] items-center justify-center overflow-hidden rounded-full border border-app-border/15 bg-app-accent text-[10px] font-bold text-app-on-accent">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          ) : (
            initialsOf(user?.fullName ?? 'Arcivo')
          )}
        </button>
        {openMenu === 'account' && (
          <div className="absolute right-0 top-[27px] z-[70] w-[220px] rounded-xl border border-app-border/12 bg-app-panel p-1 shadow-2xl">
            <div className="px-2.5 py-1.5">
              <p className="truncate text-[11px] font-bold text-app-text">{user?.fullName ?? 'Arcivo'}</p>
              <p className="truncate text-[9.5px] text-app-subtle">{user?.email ?? (user?.username && '@' + user.username) ?? 'Account'}</p>
            </div>
            <MenuDivider />
            <MenuItem icon={Settings} appIcon="settings" label="Profile & Settings…" onClick={() => run(onOpenAccount)} />
            <MenuItem icon={LogOut} label="Log Out" onClick={() => run(onLogout)} />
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
        aria-expanded={open}
        className={`h-[22px] rounded-md px-2 text-[11.5px] font-medium transition-colors ${
          open ? 'bg-app-accent/15 text-app-text' : 'text-app-muted hover:bg-app-hover/10 hover:text-app-text'
        }`}>
        {label}
      </button>
      {open && (
        <div className="absolute left-0 top-[26px] min-w-[206px] rounded-xl border border-app-border/12 bg-app-panel p-1 shadow-2xl">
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
  onClick,
}: {
  icon: LucideIcon;
  appIcon?: IconName | 'arcivo';
  label: string;
  shortcut?: string;
  folderId?: string;
  iconColor?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-[5px] text-left text-[11.5px] font-medium text-app-text transition-colors hover:bg-app-accent/12 hover:text-app-accent">
      {appIcon === 'arcivo' ? <ArcivoLogo size={19} /> :
        <SymbolIcon folderId={folderId} icon={Icon} app={appIcon} color={iconColor} />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut && <span className="text-[9.5px] font-medium text-app-subtle">{shortcut}</span>}
    </button>
  );
}

function MenuDivider() {
  return <div className="my-1 h-px bg-app-border/10" />;
}
