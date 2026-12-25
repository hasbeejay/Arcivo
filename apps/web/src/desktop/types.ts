import type { ResourceKind } from '../data/workspace';

export type SmartView = 'all' | 'liked' | 'recent' | 'notes' | 'watchlist' | 'bin';

export type FinderLocation =
  | { type: 'smart'; id: SmartView }
  | { type: 'folder'; id: string }
  | { type: 'collection'; id: string }
  | { type: 'kind'; id: ResourceKind };

export type DesktopApp = 'finder' | 'settings' | 'notes' | 'friday';

export const appNames = { finder: 'Finder', settings: 'Settings', notes: 'Notes', friday: 'FRIDAY' } as const;

export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesktopWindowState {
  id: string;
  app: DesktopApp;
  title: string;
  bounds: WindowBounds;
  restoreBounds?: WindowBounds;
  z: number;
  minimized: boolean;
  maximized: boolean;
  finder?: FinderLocation;
  finderKey: number;
}

export const MENUBAR_HEIGHT = 30;
export const DOCK_HEIGHT = 86;
export const WINDOW_MARGIN = 12;

export const kindTitles: Record<ResourceKind, string> = {
  article: 'Articles',
  video: 'Videos',
  book: 'Books',
  paper: 'Papers',
  code: 'Code',
  thread: 'Threads',
  music: 'Music',
  movie: 'Movies',
  series: 'TV series',
  episode: 'TV episodes',
  streaming: 'Streaming',
  podcast: 'Podcasts',
  game: 'Games',
  course: 'Courses',
  product: 'Products',
  recipe: 'Recipes',
  place: 'Places',
  event: 'Events',
  document: 'Documents',
  image: 'Images',
  app: 'Apps',
};

const smartTitles: Record<SmartView, string> = {
  bin: 'Recycle Bin',
  all: 'All Saves',
  watchlist: 'Watchlist',
  liked: 'Liked',
  recent: 'Recent',
  notes: 'Notes',
};

export function sameLocation(a: FinderLocation, b: FinderLocation): boolean {
  return a.type === b.type && a.id === b.id;
}

export function locationTitle(
  location: FinderLocation,
  folders: { id: string; name: string }[],
  collections: { id: string; name: string }[] = [],
): string {
  if (location.type === 'smart') return smartTitles[location.id];
  if (location.type === 'folder') {
    return folders.find((folder) => folder.id === location.id)?.name ?? 'Folder';
  }
  if (location.type === 'collection') {
    return collections.find((collection) => collection.id === location.id)?.name ?? 'Collection';
  }
  return kindTitles[location.id];
}

export function smartLocation(id: SmartView): FinderLocation {
  return { type: 'smart', id };
}
