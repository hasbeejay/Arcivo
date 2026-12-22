import { categories, catalogCategory, type Category, type WatchStatus } from '../../../api/src/modules/scraper/catalog';
export { categories, isWatchable, watchLabels, type WatchStatus } from '../../../api/src/modules/scraper/catalog';
import { Film, Tv, Clapperboard, MonitorPlay, Podcast, Gamepad2, GraduationCap, ShoppingBag, CookingPot, MapPin, CalendarDays, Files, Image as ImageIcon, AppWindow } from 'lucide-react';
import type { Rules } from '../../../api/src/modules/collections/rules';
import {
  BookOpen,
  Code2,
  FileText,
  MessagesSquare,
  Music2,
  PlayCircle,
  ScrollText,
  type LucideIcon,
} from 'lucide-react';

export type WorkspaceTab = 'home' | 'favorites' | 'recent' | 'notes';

export type ResourceKind = Category;

export interface WorkspaceFolder {
  id: string;
  name: string;
  color: string;
  description: string;
}

export interface WorkspaceNote {
  title: string;
  body: string;
  updatedAt: string;
}

export interface WorkspaceTag {
  id: string;
  name: string;
  color: string;
  count: number;
}

export interface WorkspaceCollection {
  rules?: Rules | null;
  id: string;
  name: string;
  description: string;
  color: string;
  count: number;
  resourceIds: string[];
}

export interface WorkspaceResource {
  id: string;
  url: string;
  title: string;
  description: string;
  kind: ResourceKind;
  trail?: string[];
  watchStatus?: WatchStatus | null;
  folderId: string;
  tags: string[];
  isFavorite: boolean;
  createdAt: string;
  readingMinutes: number;
  durationMinutes?: number | null;
  hasSnapshot: boolean;
  aiSummary: string[];
  thumbnailUrl?: string | null;
  faviconUrl?: string | null;
  siteName?: string | null;
  author?: string | null;
  note?: WorkspaceNote;
}

export const folderPalette = ['#7B9F86', '#E84A5F', '#FF847C', '#B57A4C', '#6C999C', '#96B49E'];

export const kindMeta: Record<
  ResourceKind,
  { label: string; gradient: string; icon: LucideIcon; note: string }
> = {
  movie: { label: categories.movie, gradient: 'from-indigo-900 to-rose-500', icon: Film, note: 'Link saved' },
  series: { label: categories.series, gradient: 'from-violet-800 to-indigo-400', icon: Tv, note: 'Link saved' },
  episode: { label: categories.episode, gradient: 'from-sky-800 to-cyan-500', icon: Clapperboard, note: 'Link saved' },
  streaming: { label: categories.streaming, gradient: 'from-slate-900 to-violet-600', icon: MonitorPlay, note: 'Link saved' },
  podcast: { label: categories.podcast, gradient: 'from-emerald-800 to-teal-400', icon: Podcast, note: 'Link saved' },
  game: { label: categories.game, gradient: 'from-indigo-900 to-rose-500', icon: Gamepad2, note: 'Link saved' },
  course: { label: categories.course, gradient: 'from-violet-800 to-indigo-400', icon: GraduationCap, note: 'Link saved' },
  product: { label: categories.product, gradient: 'from-sky-800 to-cyan-500', icon: ShoppingBag, note: 'Link saved' },
  recipe: { label: categories.recipe, gradient: 'from-slate-900 to-violet-600', icon: CookingPot, note: 'Link saved' },
  place: { label: categories.place, gradient: 'from-emerald-800 to-teal-400', icon: MapPin, note: 'Link saved' },
  event: { label: categories.event, gradient: 'from-indigo-900 to-rose-500', icon: CalendarDays, note: 'Link saved' },
  document: { label: categories.document, gradient: 'from-violet-800 to-indigo-400', icon: Files, note: 'Link saved' },
  image: { label: categories.image, gradient: 'from-sky-800 to-cyan-500', icon: ImageIcon, note: 'Link saved' },
  app: { label: categories.app, gradient: 'from-slate-900 to-violet-600', icon: AppWindow, note: 'Link saved' },
  article: {
    label: 'Article',
    gradient: 'from-brand-berry-600 via-brand-berry-500 to-brand-coral-500',
    icon: FileText,
    note: 'Reader copy saved',
  },
  video: {
    label: 'Video',
    gradient: 'from-brand-berry-700 via-brand-berry-600 to-brand-caramel-500',
    icon: PlayCircle,
    note: 'Transcript captured',
  },
  book: {
    label: 'Book',
    gradient: 'from-brand-caramel-600 via-brand-caramel-500 to-brand-berry-600',
    icon: BookOpen,
    note: 'Chapters indexed',
  },
  paper: {
    label: 'Paper',
    gradient: 'from-brand-teal-700 via-brand-teal-600 to-brand-mist-500',
    icon: ScrollText,
    note: 'Abstract summarized',
  },
  code: {
    label: 'Code',
    gradient: 'from-brand-sage-700 via-brand-sage-600 to-brand-teal-600',
    icon: Code2,
    note: 'Repo snapshot saved',
  },
  thread: {
    label: 'Thread',
    gradient: 'from-brand-ink-800 via-brand-ink-700 to-brand-ink-600',
    icon: MessagesSquare,
    note: 'Thread flattened',
  },
  music: {
    label: 'Music',
    gradient: 'from-brand-berry-700 via-brand-berry-500 to-brand-caramel-500',
    icon: Music2,
    note: 'Audio details saved',
  },
};

export function safeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.replace(/^https?:\/\//, '').split('/')[0] || 'unknown source';
  }
}

export function hostnameFromInput(value: string): string | null {
  try {
    const normalized = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    return new URL(normalized).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function guessKind(url: string): ResourceKind {
  try {
    const detected = catalogCategory(new URL(url));
    if (detected) return detected;
  } catch { return 'article'; }
  const host = safeHostname(url).toLowerCase();
  if (host.includes('spotify') || host.includes('soundcloud') || host.includes('bandcamp') || host === 'music.apple.com') {
    return 'music';
  }
  if (host.includes('youtube') || host.includes('youtu.be') || host.includes('vimeo') || host.includes('tiktok') || host.includes('twitch')) {
    return 'video';
  }
  if (host.includes('instagram') && /(reel|reels|\/tv\/)/i.test(url)) return 'video';
  if (host.includes('arxiv') || host.includes('doi.org') || host.includes('acm.org') || host.includes('ieee')) return 'paper';
  if (host.includes('github') || host.includes('gitlab')) return 'code';
  if (host.includes('twitter') || (host === 'x.com' || host.endsWith('.x.com')) || host.includes('reddit') || host.includes('ycombinator')) {
    return 'thread';
  }
  if (host.includes('book') || host.includes('goodreads') || host.includes('openlibrary')) return 'book';
  return 'article';
}

export function titleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const slug = parsed.pathname.split('/').filter(Boolean).pop();
    if (slug) {
      const cleaned = slug
        .replace(/\.(html?|php|md)$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      if (cleaned.length > 3) {
        return cleaned.replace(/\b\w/g, (character) => character.toUpperCase()).slice(0, 80);
      }
    }
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'Untitled resource';
  }
}

export function timeAgo(iso: string): string {
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return 'unknown';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function readingLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min read`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

/** Human label for the time an archived item needs, with media-aware wording. */
export function resourceTimeLabel(
  kind: ResourceKind,
  readingMinutes: number,
  durationMinutes?: number | null,
): string {
  const minutes = durationMinutes && durationMinutes > 0 ? durationMinutes : readingMinutes;
  if (['movie','series','episode','streaming','podcast'].includes(kind)) {
    if (!durationMinutes) return kindMeta[kind].label;
    return durationMinutes >= 60
      ? Math.floor(durationMinutes / 60) + 'h' + (durationMinutes % 60 ? ' ' + durationMinutes % 60 + 'm' : '')
      : durationMinutes + ' min';
  }
  if (!minutes) return kindMeta[kind].label;
  if (kind === 'music') return `${minutes} min listen`;
  if (kind === 'video') return `${minutes} min watch`;
  return readingLabel(minutes);
}

export type SortMode = 'relevance' | 'newest' | 'oldest' | 'title';

export const sortOptions: { value: SortMode; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'title', label: 'Title A–Z' },
];
