import {
  Bookmark, Clock, Folder, FolderOpen, Image, Layers, LogOut, Minus, Moon, Palette,
  Pencil, Plus, RefreshCw, Shield, Star, StickyNote, Sun, Tag, Trash2, Tv, TvMinimalPlay, WandSparkles,
  X, type LucideIcon,
} from 'lucide-react';
import { AppIcon, FolderGlyph, type IconName } from './AppIcon';

const apps = new Map<LucideIcon, IconName>([
  [FolderOpen, 'finder'], [Bookmark, 'finder'], [StickyNote, 'notes'],
  [TvMinimalPlay, 'watchlist'], [Clock, 'recent'], [Star, 'liked'],
]);

const colors = new Map<LucideIcon, string>([
  [Layers, '#7260da'], [WandSparkles, '#8959cf'], [Palette, '#c445b9'], [Image, '#099b81'],
  [Moon, '#5047aa'], [Sun, '#ec900c'], [Shield, '#556478'], [Tv, '#25293f'],
  [Tag, '#e17b12'], [Pencil, '#e38b12'], [Minus, '#e29518'], [RefreshCw, '#009c96'],
  [Plus, '#13a557'], [X, '#ec4951'], [Trash2, '#da3048'], [LogOut, '#df4258'],
]);

// Use the same artwork for a destination in menus, sidebars and search.
export function SymbolIcon({ icon: Icon, folderId, size = 19, color, gradient, app, accent = false }: {
  icon: LucideIcon;
  folderId?: string;
  size?: number;
  color?: string;
  gradient?: string;
  app?: IconName;
  accent?: boolean;
}) {
  const destination = app ?? apps.get(Icon);
  if (destination) return <AppIcon name={destination} size={size} />;
  if (!accent && Icon === Folder) return <FolderGlyph folderId={folderId} color={color ?? '#48aaff'} size={size} />;

  const tint = accent ? 'rgb(var(--app-accent))' : color ?? colors.get(Icon) ?? '#1679ed';
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center rounded-[27%] text-white ${gradient ? 'bg-gradient-to-tr ' + gradient : ''}`}
      style={{
        width: size, height: size,
        backgroundColor: tint,
        backgroundImage: gradient ? undefined : 'linear-gradient(#ffffff38, transparent 60%, #00000018)',
        boxShadow: 'inset 0 1px 1px #ffffff45, inset 0 -1px 1px #00000015, 0 1px 2px #00000014',
      }}>
      {Icon === Folder ? <FolderGlyph folderId={folderId} color="rgb(var(--app-on-accent))" size={Math.round(size * .85)} /> :
      <Icon style={{ color: accent ? 'rgb(var(--app-on-accent))' : 'white' }} size={Math.round(size * 0.68)} strokeWidth={size < 20 ? 2.5 : 2} />}
      {accent && color && (
        <span className="absolute -bottom-px -right-px h-[38%] w-[38%] rounded-full border border-app-panel"
          style={{ backgroundColor: color }} />
      )}
    </span>
  );
}
