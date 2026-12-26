import { RecycleBin } from './RecycleBin';
import { SymbolIcon } from './SymbolIcon';
import { ItemMenuButton } from './ItemMenu';
import { FridayButton, Tools } from './Friday';
import { AppIcon, type IconName } from './AppIcon';
import { Network, Trash2, WandSparkles, TvMinimalPlay } from 'lucide-react';
import type { WorkspaceNote } from '../lib/notes';
import { useContext, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock,
  Folder as FolderIcon,
  FolderPlus,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  Palette,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  StickyNote,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ResourceCard } from '../components/workspace/ResourceCard';
import {
  kindMeta,
  safeHostname,
  timeAgo,
  type ResourceKind,
  type SortMode,
  type WorkspaceCollection,
  type WorkspaceFolder,
  type WorkspaceResource,
  type WorkspaceTag,
} from '../data/workspace';
import type { ResourceQueryInput } from '../lib/resources';
import {
  kindTitles,
  locationTitle,
  sameLocation,
  type FinderLocation,
  type SmartView,
} from './types';

interface FinderProps {
  location: FinderLocation;
  navigationKey: number;
  recentSince: number;
  notes: WorkspaceNote[];
  notesLoading: boolean;
  notesError: string;
  onRetryNotes: () => void;
  onOpenNote: (id?: string) => void;
  resources: WorkspaceResource[];
  folders: WorkspaceFolder[];
  tags: WorkspaceTag[];
  collections: WorkspaceCollection[];
  loading: boolean;
  error: string;
  compact: boolean;
  onNavigate: (location: FinderLocation) => void;
  onRetry: () => void;
  onOpenResource: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onRestore: () => void;
  onNewSave: (folderId?: string) => void;
  onCreateFolder: (name: string) => Promise<void>;
  onFolderColor: (folder: WorkspaceFolder) => void;
  onMoveResource: (resourceId: string, folderId: string) => void;
  onFolderContextMenu?: (folder: WorkspaceFolder, event: React.MouseEvent) => void;
  onCreateCollection: (name: string) => Promise<void>;
  onCollectionContextMenu?: (collection: WorkspaceCollection, event: React.MouseEvent) => void;
  onDropToCollection: (resourceId: string, collectionId: string) => void;
  onRemoveFromCollection: (collectionId: string, resourceId: string) => void;
  onSearchResources: (query: ResourceQueryInput) => Promise<WorkspaceResource[]>;
}

interface SmartItem {
  id: SmartView;
  label: string;
  icon: LucideIcon;
}

interface Filters {
  type: ResourceKind | '';
  tags: string[];
  favorite: boolean;
  folderId: string;
}

const RESULT_BATCH = 18;
const emptyFilters: Filters = { type: '', tags: [], favorite: false, folderId: '' };

const smartItems: SmartItem[] = [
  { id: 'all', label: 'All Saves', icon: Layers },
  { id: 'liked', label: 'Liked', icon: Star },
  { id: 'watchlist', label: 'Watchlist', icon: TvMinimalPlay },
  { id: 'recent', label: 'Recent', icon: Clock },
  { id: 'notes', label: 'Notes', icon: StickyNote },
];

const kindOrder = Object.keys(kindTitles) as ResourceKind[];

const viewCopy: Record<SmartView, { subtitle: string; emptyTitle: string; empty: string }> = {
  bin: { subtitle: 'Deleted items', emptyTitle: 'Your Recycle Bin is empty', empty: 'Deleted items appear here.' },
  all: {
    subtitle: 'Everything you have archived, in one place.',
    emptyTitle: 'Your archive is empty',
    empty: 'Save your first page and it will show up here.',
  },
  watchlist: {
    subtitle: 'Movies, series, episodes and videos you plan to watch or have started.',
    emptyTitle: 'Your watchlist is empty',
    empty: 'Archive a movie or series, or add a video from its details.',
  },
  liked: {
    subtitle: 'The saves you keep coming back to.',
    emptyTitle: 'Nothing liked yet',
    empty: 'Tap the heart on any save to keep it in this folder.',
  },
  recent: {
    subtitle: 'Links saved in the last seven days.',
    emptyTitle: 'Nothing recent',
    empty: 'New saves will land here first.',
  },
  notes: {
    subtitle: 'Your notebook, including notes linked to saved resources.',
    emptyTitle: 'No notes yet',
    empty: 'Write a note here or add one to a saved link.',
  },
};

function subtitleFor(
  location: FinderLocation,
  folders: WorkspaceFolder[],
  collections: WorkspaceCollection[],
): string {
  if (location.type === 'smart') return viewCopy[location.id].subtitle;
  if (location.type === 'folder') {
    const folder = folders.find((item) => item.id === location.id);
    return folder?.description || 'Everything saved in this folder.';
  }
  if (location.type === 'collection') {
    const collection = collections.find((item) => item.id === location.id);
    if (collection?.rules) return 'Smart collection · Saves appear automatically when they match all rules.';
    return collection?.description || 'A hand-picked collection of saves.';
  }
  return `Every ${kindMeta[location.id].label.toLowerCase()} you have archived.`;
}

function emptyCopy(location: FinderLocation): string {
  if (location.type === 'smart') return viewCopy[location.id].empty;
  if (location.type === 'folder') return 'Save a link into this folder to keep it here.';
  if (location.type === 'collection') return 'Drag a save onto this collection to add it here.';
  return `Save a ${kindMeta[location.id].label.toLowerCase()} from the web and it will appear here.`;
}

function emptyTitle(location: FinderLocation): string {
  if (location.type === 'smart') return viewCopy[location.id].emptyTitle;
  if (location.type === 'folder') return 'This folder is empty';
  if (location.type === 'collection') return 'This collection is empty';
  return `No ${kindMeta[location.id].label.toLowerCase()} saves yet`;
}

function matchesQuery(resource: WorkspaceResource, folders: WorkspaceFolder[], query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  const folderName = folders.find((folder) => folder.id === resource.folderId)?.name ?? '';
  return [
    resource.title,
    resource.description,
    safeHostname(resource.url),
    folderName,
    ...resource.tags,
    resource.note?.title ?? '',
    resource.note?.body ?? '',
    ...resource.aiSummary,
  ]
    .join(' ')
    .toLowerCase()
    .includes(normalized);
}

function matchesFilters(resource: WorkspaceResource, filters: Filters): boolean {
  if (filters.type && resource.kind !== filters.type) return false;
  if (filters.favorite && !resource.isFavorite) return false;
  if (filters.folderId && resource.folderId !== filters.folderId) return false;
  if (
    filters.tags.length &&
    !filters.tags.every((tag) => resource.tags.some((name) => name.toLowerCase() === tag.toLowerCase()))
  ) {
    return false;
  }
  return true;
}

export function Finder({
  location,
  navigationKey,
  recentSince,
  notes: notebook,
  notesLoading,
  notesError,
  onRetryNotes,
  onOpenNote,
  resources,
  folders,
  tags,
  collections,
  loading: archiveLoading,
  error: archiveError,
  compact,
  onNavigate,
  onRetry,
  onOpenResource,
  onToggleFavorite,
  onRestore,
  onNewSave,
  onCreateFolder,
  onFolderColor,
  onMoveResource,
  onFolderContextMenu,
  onCreateCollection,
  onCollectionContextMenu,
  onDropToCollection,
  onRemoveFromCollection,
  onSearchResources,
}: FinderProps) {
  const openTool = useContext(Tools);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [sort, setSort] = useState<SortMode>('newest');
  // Store stable tag IDs, then resolve names for the API and filter pills.
  const [selection, setFilters] = useState<Filters>(emptyFilters);
  const filters = useMemo(() => ({
    ...selection,
    folderId: folders.some(folder => folder.id === selection.folderId) ? selection.folderId : '',
    tags: tags.filter(tag => selection.tags.includes(tag.id)).map(tag => tag.name),
  }), [selection, folders, tags]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newCollectionOpen, setNewCollectionOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [dropFolderId, setDropFolderId] = useState<string | null>(null);
  const [dropCollectionId, setDropCollectionId] = useState<string | null>(null);
  const [serverResults, setServerResults] = useState<WorkspaceResource[] | null>(null);
  const [searching, setSearching] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuery('');
    setFilters(emptyFilters);
    setFilterOpen(false);
    setNewFolderOpen(false);
    setNewCollectionOpen(false);
    if (sort === 'relevance') setSort('newest');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigationKey]);

  useEffect(() => {
    if (!filterOpen) return;
    const handlePointer = (event: PointerEvent) => {
      if (!filterMenuRef.current?.contains(event.target as Node)) setFilterOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFilterOpen(false);
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [filterOpen]);

  const title = locationTitle(location, folders, collections);
  const currentFolder =
    location.type === 'folder' ? folders.find((folder) => folder.id === location.id) : undefined;
  const currentCollection =
    location.type === 'collection'
      ? collections.find((collection) => collection.id === location.id)
      : undefined;

  const trimmedQuery = query.trim();
  const hasSearch = trimmedQuery.length >= 2;
  const activeFilterCount =
    (filters.type ? 1 : 0) +
    filters.tags.length +
    (filters.favorite ? 1 : 0) +
    (filters.folderId ? 1 : 0);
  const hasFilters = activeFilterCount > 0;
  const isBin = location.type === 'smart' && location.id === 'bin';
  const openBin = () => onNavigate({ type: 'smart', id: 'bin' });
  const isNotes = location.type === 'smart' && location.id === 'notes';
  const loading = isNotes ? notesLoading : archiveLoading;
  const error = isNotes ? notesError : archiveError;
  const serverActive = !isBin && !isNotes && (hasSearch || hasFilters);
  const folderById = useMemo(() => new Map(folders.map(folder => [folder.id, folder])), [folders]);
  // Keep card callbacks stable while always dispatching to the latest desktop state.
  const handlers = useRef({ onOpenResource, onToggleFavorite, onRemoveFromCollection });
  useLayoutEffect(() => {
    handlers.current = { onOpenResource, onToggleFavorite, onRemoveFromCollection };
  }, [onOpenResource, onToggleFavorite, onRemoveFromCollection]);
  const collectionId = currentCollection?.rules ? undefined : currentCollection?.id;
  const cardActions = useMemo(() => ({
    onOpen: (id: string) => handlers.current.onOpenResource(id),
    onToggleFavorite: (id: string) => handlers.current.onToggleFavorite(id),
    onRemove: collectionId
      ? (id: string) => handlers.current.onRemoveFromCollection(collectionId, id)
      : undefined,
  }), [collectionId]);

  useEffect(() => {
    if (!serverActive) {
      setServerResults(null);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setServerResults(null);
    const timer = window.setTimeout(() => {
      const requestSort: SortMode = hasSearch
        ? sort
        : sort === 'relevance'
          ? 'newest'
          : sort;
      onSearchResources({
        ...(hasSearch ? { q: trimmedQuery } : {}),
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.tags.length ? { tags: filters.tags } : {}),
        ...(filters.favorite ? { favorite: true } : {}),
        ...(filters.folderId ? { folderId: filters.folderId } : {}),
        sort: requestSort,
      })
        .then((results) => {
          if (cancelled) return;
          setServerResults(results);
          setSearching(false);
        })
        .catch(() => {
          if (cancelled) return;
          setServerResults(null);
          setSearching(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    serverActive,
    hasSearch,
    trimmedQuery,
    filters.type,
    filters.tags,
    filters.favorite,
    filters.folderId,
    sort,
    onSearchResources,
    resources,
  ]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    folders.forEach((folder) => {
      counts[folder.id] = 0;
    });
    resources.forEach((resource) => {
      if (resource.folderId in counts) counts[resource.folderId] += 1;
    });
    return counts;
  }, [folders, resources]);

  const watchlist = useMemo(() => resources.filter(item =>
    item.watchStatus === 'later' || item.watchStatus === 'watching'), [resources]);
  const favouriteCount = useMemo(
    () => resources.filter((resource) => resource.isFavorite).length,
    [resources],
  );
  const noteCount = notebook.length;
  const kindCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    resources.forEach((resource) => {
      counts[resource.kind] = (counts[resource.kind] ?? 0) + 1;
    });
    return counts;
  }, [resources]);

  const recent = useMemo(
    () => resources.filter(resource => Date.parse(resource.createdAt) >= recentSince),
    [resources, recentSince],
  );
  const baseList = useMemo(() => {
    if (location.type === 'smart' && location.id === 'watchlist') return watchlist;
    if (location.type === 'smart' && location.id === 'recent') return recent;
    if (location.type === 'collection') {
      const collection = collections.find((item) => item.id === location.id);
      if (!collection) return [];
      const byId = new Map(resources.map((resource) => [resource.id, resource]));
      return collection.resourceIds
        .map((id) => byId.get(id))
        .filter((resource): resource is WorkspaceResource => Boolean(resource));
    }
    return resources.filter((resource) => {
      if (location.type === 'smart') {
        if (location.id === 'liked') return resource.isFavorite;
        return true;
      }
      if (location.type === 'folder') return resource.folderId === location.id;
      return resource.kind === location.id;
    });
  }, [collections, location, resources, recent, watchlist]);

  const visible = useMemo(() => {
    if (serverActive && serverResults !== null) {
      const localById = new Map(resources.map((resource) => [resource.id, resource]));
      const locationIds = new Set(baseList.map((resource) => resource.id));
      // Keep server ordering (relevance / newest / title) for the active filters,
      // scoped to the location currently open in the Finder.
      return serverResults
        .filter((resource) => locationIds.has(resource.id))
        .map((resource) => localById.get(resource.id) ?? resource);
    }

    const list = baseList.filter(
      (resource) => matchesFilters(resource, filters) && matchesQuery(resource, folders, query),
    );
    return [...list].sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      const aTime = new Date(a.createdAt).getTime();
      const bTime = new Date(b.createdAt).getTime();
      return sort === 'oldest' ? aTime - bTime : bTime - aTime;
    });
  }, [baseList, filters, folders, query, resources, serverActive, serverResults, sort]);

  // Standalone notes have no resource, and several notes can share one save.
  const resourceById = useMemo(() => new Map(resources.map(r => [r.id, r])), [resources]);
  const notes = useMemo(() => {
    if (!isNotes) return [];
    const term = trimmedQuery.toLowerCase();
    return notebook.filter(note => {
      const linked = note.resourceId ? resourceById.get(note.resourceId) : undefined;
      if (hasFilters && (!linked || !matchesFilters(linked, filters))) return false;
      if (!term) return true;
      const folder = linked && folders.find(item => item.id === linked.folderId);
      return [note.title, note.contentMarkdown, note.resource?.title, note.resource?.url,
        linked?.description, folder?.name, ...(linked?.tags ?? [])]
        .some(field => field?.toLowerCase().includes(term));
    }).sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      const delta = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      return sort === 'oldest' ? -delta : delta;
    });
  }, [isNotes, notebook, trimmedQuery, resourceById, hasFilters, filters, folders, sort]);

  const itemCount = isNotes ? notes.length : visible.length;
  // Filter and count the complete dataset, but mount cards only as the user approaches them.
  const scrollPane = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const [limit, setLimit] = useState(RESULT_BATCH);
  const hasMore = !loading && !error && limit < itemCount;
  useLayoutEffect(() => {
    setLimit(RESULT_BATCH);
    if (scrollPane.current) scrollPane.current.scrollTop = 0;
  }, [navigationKey, view, trimmedQuery, selection, sort]);

  useEffect(() => {
    const target = moreButton.current;
    if (!hasMore || !target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      startTransition(() => setLimit(current => current === limit ? current + RESULT_BATCH : current));
    }, { root: scrollPane.current, rootMargin: '0px 0px 450px 0px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, limit]);

  const hasQuery = trimmedQuery.length > 0;
  const hasNarrowing = hasQuery || hasFilters;

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (!isNotes && value.trim().length >= 2 && sort === 'newest') setSort('relevance');
    if (value.trim().length < 2 && sort === 'relevance') setSort('newest');
  };

  const clearAll = () => {
    setQuery('');
    setFilters(emptyFilters);
    if (sort === 'relevance') setSort('newest');
  };

  const clearFilters = () => setFilters(emptyFilters);

  const toggleTag = (name: string) => {
    const id = tags.find(tag => tag.name === name)?.id;
    if (!id) return;
    setFilters((current) => ({
      ...current,
      tags: current.tags.includes(id)
        ? current.tags.filter((tag) => tag !== id)
        : [...current.tags, id],
    }));
  };

  const submitFolder = async () => {
    const name = newFolderName.trim();
    if (!name || creatingFolder) return;
    setCreatingFolder(true);
    try {
      await onCreateFolder(name);
      setNewFolderName('');
      setNewFolderOpen(false);
    } finally {
      setCreatingFolder(false);
    }
  };

  const submitCollection = async () => {
    const name = newCollectionName.trim();
    if (!name || creatingCollection) return;
    setCreatingCollection(true);
    try {
      await onCreateCollection(name);
      setNewCollectionName('');
      setNewCollectionOpen(false);
    } finally {
      setCreatingCollection(false);
    }
  };

  const smartRows = smartItems.map((item) => {
    const count =
      item.id === 'watchlist' ? watchlist.length : item.id === 'liked' ? favouriteCount : item.id === 'notes' ? noteCount : item.id === 'recent' ? recent.length : resources.length;
    return { ...item, count };
  });

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 px-3.5 pb-2 pt-3">
        <AppIcon name="finder" size={24} />
        <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-app-muted">
          Finder
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2 pb-3">
        <SidebarGroup label="Favorites">
          {smartRows.map((item) => {
            const Icon = item.icon;
            const active = sameLocation(location, { type: 'smart', id: item.id });
            return (
              <SidebarRow
                key={item.id}
                active={active}
                icon={Icon}
                appIcon={item.id === 'all' ? 'finder' : undefined}
                label={item.label}
                count={item.count}
                onClick={() => onNavigate({ type: 'smart', id: item.id })}
              />
            );
          })}
          <SidebarRow active={isBin} icon={Trash2} label="Recycle Bin" onClick={openBin} />
        </SidebarGroup>

        <SidebarGroup label="Library">
          {kindOrder.filter(kind => kindCounts[kind] || (location.type === 'kind' && location.id === kind)).map((kind) => {
            const meta = kindMeta[kind];
            const Icon = meta.icon;
            return (
              <SidebarRow
                key={kind}
                active={sameLocation(location, { type: 'kind', id: kind })}
                icon={Icon}
                label={kindTitles[kind]}
                count={kindCounts[kind] ?? 0}
                onClick={() => onNavigate({ type: 'kind', id: kind })}
              />
            );
          })}
        </SidebarGroup>

        <SidebarGroup
          label="Folders"
          action={
            <button
              type="button"
              onClick={() => setNewFolderOpen((open) => !open)}
              aria-label="Create a folder"
              className="rounded-md p-1 text-app-subtle transition-colors hover:bg-app-hover/10 hover:text-app-text">
              <FolderPlus className="h-3 w-3" />
            </button>
          }>
          {folders.map((folder) => (
            <SidebarRow
              key={folder.id}
              active={sameLocation(location, { type: 'folder', id: folder.id })}
              icon={FolderIcon}
              folderId={folder.id}
              color={folder.color}
              label={folder.name}
              count={folderCounts[folder.id] ?? 0}
              onClick={() => onNavigate({ type: 'folder', id: folder.id })}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setDropFolderId(folder.id);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDropFolderId(null);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDropFolderId(null);
                const resourceId = event.dataTransfer.getData('text/arcivo-resource') || event.dataTransfer.getData('text/plain');
                if (resourceId) onMoveResource(resourceId, folder.id);
              }}
              onContextMenu={
                onFolderContextMenu
                  ? (event) => {
                      event.preventDefault();
                      onFolderContextMenu(folder, event);
                    }
                  : undefined
              }
              dropActive={dropFolderId === folder.id}
            />
          ))}

          {newFolderOpen ? (
            <form
              className="px-1.5 pt-1"
              onSubmit={(event) => {
                event.preventDefault();
                void submitFolder();
              }}>
              <div className="flex items-center gap-1 rounded-lg border border-app-accent/30 bg-app-card/70 px-2 py-1">
                <SymbolIcon accent icon={FolderIcon} size={16} />
                <input
                  autoFocus
                  value={newFolderName}
                  onChange={(event) => setNewFolderName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      setNewFolderOpen(false);
                      setNewFolderName('');
                    }
                  }}
                  placeholder="New folder"
                  aria-label="New folder name"
                  className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-app-text outline-none placeholder:text-app-subtle"
                />
                <button
                  type="submit"
                  disabled={!newFolderName.trim() || creatingFolder}
                  aria-label="Create folder"
                  className="rounded p-0.5 text-app-accent disabled:opacity-40">
                  {creatingFolder ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                </button>
              </div>
            </form>
          ) : null}
        </SidebarGroup>

        <SidebarGroup
          label="Collections"
          action={
            <button
              type="button"
              onClick={() => setNewCollectionOpen((open) => !open)}
              aria-label="Create a collection"
              className="rounded-md p-1 text-app-subtle transition-colors hover:bg-app-hover/10 hover:text-app-text">
              <Plus className="h-3 w-3" />
            </button>
          }>
          {collections.map((collection) => (
            <SidebarRow
              key={collection.id}
              active={sameLocation(location, { type: 'collection', id: collection.id })}
              icon={collection.rules ? WandSparkles : Layers}
              color={collection.color}
              label={collection.name}
              count={collection.count}
              onClick={() => onNavigate({ type: 'collection', id: collection.id })}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
                setDropCollectionId(collection.id);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDropCollectionId(null);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDropCollectionId(null);
                const resourceId = event.dataTransfer.getData('text/arcivo-resource') || event.dataTransfer.getData('text/plain');
                if (resourceId) onDropToCollection(resourceId, collection.id);
              }}
              onContextMenu={
                onCollectionContextMenu
                  ? (event) => {
                      event.preventDefault();
                      onCollectionContextMenu(collection, event);
                    }
                  : undefined
              }
              dropActive={dropCollectionId === collection.id}
            />
          ))}

          {newCollectionOpen ? (
            <form
              className="px-1.5 pt-1"
              onSubmit={(event) => {
                event.preventDefault();
                void submitCollection();
              }}>
              <div className="flex items-center gap-1 rounded-lg border border-app-accent/30 bg-app-card/70 px-2 py-1">
                <Layers className="h-3 w-3 shrink-0 text-app-subtle" />
                <input
                  autoFocus
                  value={newCollectionName}
                  onChange={(event) => setNewCollectionName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      setNewCollectionOpen(false);
                      setNewCollectionName('');
                    }
                  }}
                  placeholder="New collection"
                  aria-label="New collection name"
                  className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-app-text outline-none placeholder:text-app-subtle"
                />
                <button
                  type="submit"
                  disabled={!newCollectionName.trim() || creatingCollection}
                  aria-label="Create collection"
                  className="rounded p-0.5 text-app-accent disabled:opacity-40">
                  {creatingCollection ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                </button>
              </div>
            </form>
          ) : collections.length === 0 ? (
            <p className="px-2 pt-0.5 text-[9.5px] leading-relaxed text-app-subtle">
              Group saves into curated lists.
            </p>
          ) : null}
        </SidebarGroup>
      </div>

      <div className="border-t border-app-border/10 px-3.5 py-2.5">
        <p className="flex items-center gap-1.5 text-[9.5px] font-medium text-app-subtle">
          <ShieldCheck className="h-3 w-3 text-brand-sage-600 dark:text-brand-sage-400" />
          Synced with your browser
        </p>
      </div>
    </div>
  );

  const compactNav = (
    <div className="flex gap-1.5 overflow-x-auto border-b border-app-border/10 px-2.5 py-2">
      {[
        ...smartItems.map((item) => ({
          key: `smart-${item.id}`,
          label: item.label,
          glyph: <SymbolIcon accent icon={item.icon} size={16} app={item.id === 'all' ? 'finder' : undefined} />,
          active: sameLocation(location, { type: 'smart', id: item.id }),
          go: () => onNavigate({ type: 'smart', id: item.id }),
          context: undefined,
        })),
        {
          key: 'recycle-bin', label: 'Recycle Bin', active: isBin,
          glyph: <SymbolIcon icon={Trash2} accent size={16} />,
          go: openBin, context: undefined,
        },
        ...folders.map((folder) => ({
          key: `folder-${folder.id}`,
          label: folder.name,
          glyph: <SymbolIcon accent icon={FolderIcon} folderId={folder.id} color={folder.color} size={16} />,
          active: sameLocation(location, { type: 'folder', id: folder.id }),
          go: () => onNavigate({ type: 'folder', id: folder.id }),
          context: onFolderContextMenu
            ? (event: React.MouseEvent) => {
                event.preventDefault();
                onFolderContextMenu(folder, event);
              }
            : undefined,
        })),
        ...collections.map((collection) => ({
          key: `collection-${collection.id}`,
          label: collection.name,
          glyph: <SymbolIcon accent icon={collection.rules ? WandSparkles : Layers} color={collection.color} size={16} />,
          active: sameLocation(location, { type: 'collection', id: collection.id }),
          go: () => onNavigate({ type: 'collection', id: collection.id }),
          context: onCollectionContextMenu
            ? (event: React.MouseEvent) => {
                event.preventDefault();
                onCollectionContextMenu(collection, event);
              }
            : undefined,
        })),
      ].map((item) => {
        return (
          <button
            key={item.key}
            type="button"
            onClick={item.go}
            onContextMenu={item.context}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              item.active
                ? 'border-app-accent/30 bg-app-accent/15 text-app-accent'
                : 'border-app-border/10 bg-app-card/40 text-app-muted'
            }`}>
            {item.glyph}
            {item.label}
          </button>
        );
      })}
    </div>
  );

  const activeFolderFilter = filters.folderId
    ? folders.find((folder) => folder.id === filters.folderId)
    : undefined;

  return (
    <div className="flex min-h-0 flex-1">
      {!compact && (
        <aside className="w-[186px] shrink-0 border-r border-app-border/10 bg-app-panel/30">
          {sidebar}
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {compact && compactNav}
        {isBin ? (
          <RecycleBin refresh={onRestore} revision={[navigationKey, resources.length, notebook.length, folders.length, tags.length, collections.length].join('-')} />
        ) : <>

        <div className="finder-tools flex flex-wrap items-center gap-2 border-b border-app-border/10 px-3 py-2">
          {currentFolder && (
            <button type="button" aria-label="Customize folder" title="Customize folder"
              onClick={() => onFolderColor(currentFolder)} className="arcivo-action-glyph !h-8 !w-8 hover:ring-1 hover:ring-app-accent/50">
              <Palette size={15} />
            </button>
          )}
          <div data-view={view} className="finder-view flex items-center gap-0.5 rounded-lg border border-app-border/10 bg-app-card/50 p-0.5">
            <button
              type="button"
              onClick={() => setView('grid')}
              aria-label="Grid view"
              aria-pressed={view === 'grid'}
              className={`rounded-md p-1.5 transition-colors ${
                view === 'grid' ? 'text-app-accent' : 'text-app-subtle hover:text-app-text'
              }`}>
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              aria-label="List view"
              aria-pressed={view === 'list'}
              className={`rounded-md p-1.5 transition-colors ${
                view === 'list' ? 'text-app-accent' : 'text-app-subtle hover:text-app-text'
              }`}>
              <List className="h-3.5 w-3.5" />
            </button>
          </div>

          <label className="finder-search flex min-w-[140px] flex-1 items-center gap-2 rounded-lg border border-app-control bg-app-card/50 px-2.5 py-1.5 focus-within:border-app-accent/40">
            {searching && serverActive ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-app-accent" />
            ) : (
              <Search className="h-3.5 w-3.5 shrink-0 text-app-subtle" />
            )}
            <input
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
              placeholder="Search this view"
              aria-label="Search this view"
              className="min-w-0 flex-1 bg-transparent text-[12px] font-medium text-app-text outline-none placeholder:text-app-subtle"
            />
            {hasQuery && (
              <button
                type="button"
                onClick={() => handleQueryChange('')}
                aria-label="Clear search"
                className="rounded p-0.5 text-app-subtle hover:text-app-text">
                <X className="h-3 w-3" />
              </button>
            )}
          </label>

          <div className="relative" ref={filterMenuRef}>
            <button
              type="button"
              onClick={() => setFilterOpen((open) => !open)}
              aria-label="Filters"
              aria-expanded={filterOpen}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                filterOpen || hasFilters
                  ? 'border-app-accent/35 bg-app-accent/12 text-app-accent'
                  : 'border-app-border/10 bg-app-card/50 text-app-muted hover:text-app-text'
              }`}>
              <SlidersHorizontal className="h-3 w-3" />
              <span className="hidden sm:inline">Filters</span>
              {activeFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-app-accent px-1 text-[10px] font-bold text-app-on-accent">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {filterOpen && (
              <div
                role="dialog"
                aria-label="Filter saves"
                className="absolute right-0 top-full z-40 mt-1.5 max-h-[min(52vh,390px)] overflow-y-auto w-[290px] max-w-[calc(100vw-24px)] rounded-xl border border-app-border/15 bg-app-panel/95 p-3 text-left shadow-2xl backdrop-blur-lg">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-app-subtle">Filters</span>
                  <button
                    type="button"
                    onClick={clearFilters}
                    disabled={!hasFilters}
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-app-accent transition-colors hover:bg-app-accent/10 disabled:opacity-40">
                    Clear all
                  </button>
                </div>

                <div className="mt-2.5">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-app-subtle">Type</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {(['', ...kindOrder] as (ResourceKind | '')[]).map((kind) => {
                      const active = filters.type === kind;
                      return (
                        <button
                          key={kind || 'all'}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setFilters((current) => ({ ...current, type: kind }))}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                            active
                              ? 'border-app-accent/40 bg-app-accent/15 text-app-accent'
                              : 'border-app-border/10 bg-app-card/50 text-app-muted hover:text-app-text'
                          }`}>
                          {kind ? <SymbolIcon accent icon={kindMeta[kind].icon} size={14} /> : <AppIcon name="finder" size={14} />}
                          {kind ? kindMeta[kind].label : 'All'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-2.5">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-app-subtle">
                    Tags <span className="font-normal normal-case tracking-normal">(match all)</span>
                  </p>
                  {tags.length > 0 ? (
                    <div className="mt-1.5 flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                      {tags.map((tag) => {
                        const active = filters.tags.includes(tag.name);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleTag(tag.name)}
                            className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                              active
                                ? 'border-app-accent/45 bg-app-accent/15 text-app-accent'
                                : 'border-app-border/10 bg-app-card/50 text-app-muted hover:text-app-text'
                            }`}>
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: tag.color }}
                            />
                            {tag.name}
                            {active && <Check className="h-2.5 w-2.5" />}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-1 text-[10px] text-app-subtle">No tags yet — add one when saving.</p>
                  )}
                </div>

                <div className="mt-2.5">
                  <label className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-app-subtle">
                    Folder
                    <select
                      value={filters.folderId}
                      onChange={(event) =>
                        setFilters((current) => ({ ...current, folderId: event.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-app-border/15 bg-app-card/70 px-2 py-1.5 text-[11px] font-medium normal-case tracking-normal text-app-text outline-none focus:border-app-accent/40">
                      <option value="">Any folder</option>
                      {folders.map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {folder.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <button
                  type="button"
                  aria-pressed={filters.favorite}
                  onClick={() => setFilters((current) => ({ ...current, favorite: !current.favorite }))}
                  className={`mt-2.5 flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    filters.favorite
                      ? 'border-brand-caramel-500/40 bg-brand-caramel-500/10 text-brand-caramel-700 dark:text-brand-cream-300'
                      : 'border-app-border/10 bg-app-card/50 text-app-muted hover:text-app-text'
                  }`}>
                  <AppIcon name="liked" size={16} />
                  Liked only
                  {filters.favorite && <Check className="ml-auto h-3 w-3" />}
                </button>
              </div>
            )}
          </div>

          <div className="relative hidden sm:block">
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortMode)}
              aria-label={isNotes ? 'Sort notes' : 'Sort saves'}
              className="cursor-pointer appearance-none rounded-lg border border-app-border/10 bg-app-card/50 py-1.5 pl-2.5 pr-7 text-[11px] font-semibold text-app-muted outline-none">
              {!isNotes && hasSearch && <option value="relevance">Relevance</option>}
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="title">Title</option>
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-app-subtle"
            />
          </div>

          <button
            type="button"
            aria-label={isNotes ? 'New Note' : 'New Save'}
            onClick={() => isNotes ? onOpenNote() : onNewSave(currentFolder?.id)}
            className="flex items-center gap-1.5 rounded-lg arcivo-primary px-2.5 py-1.5 text-[11px] font-semibold shadow-sm shadow-brand-berry-600/25 transition-transform hover:-translate-y-0.5">
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{isNotes ? 'New Note' : 'New Save'}</span>
          </button>
        </div>

        {hasFilters && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-app-border/10 px-3 py-1.5">
            {filters.type && (
              <FilterPill
                label={kindMeta[filters.type].label}
                onRemove={() => setFilters((current) => ({ ...current, type: '' }))}
              />
            )}
            {filters.tags.map((tagName) => {
              const tagColor = tags.find((tag) => tag.name === tagName)?.color;
              return (
                <FilterPill
                  key={tagName}
                  label={`#${tagName}`}
                  color={tagColor}
                  onRemove={() => toggleTag(tagName)}
                />
              );
            })}
            {filters.favorite && (
              <FilterPill
                label="Liked"
                onRemove={() => setFilters((current) => ({ ...current, favorite: false }))}
              />
            )}
            {activeFolderFilter && (
              <FilterPill
                label={activeFolderFilter.name}
                color={activeFolderFilter.color}
                onRemove={() => setFilters((current) => ({ ...current, folderId: '' }))}
              />
            )}
            <button
              type="button"
              onClick={clearFilters}
              className="ml-0.5 text-[10px] font-semibold text-app-subtle underline-offset-2 hover:text-app-text hover:underline">
              Clear all
            </button>
          </div>
        )}

        <div ref={scrollPane} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-3 sm:px-4">
          <div className="finder-discovery mb-3 flex flex-wrap gap-1.5">
            <button onClick={() => openTool({ type: 'graph' })}><Network size={14}/>Knowledge graph</button>
            <button onClick={() => openTool({ type: 'smart', folderId: currentFolder?.id })}>
              <WandSparkles size={14}/>Smart collection
            </button>
            {currentCollection?.rules && <button onClick={() => openTool({ type: 'smart', collection: currentCollection })}>Edit rules</button>}
            {currentFolder && <FridayButton target={{ type: 'folder', id: currentFolder.id, title }}/>}
            {currentCollection && <FridayButton target={{ type: 'collection', id: currentCollection.id, title }}/>}
          </div>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold tracking-tight text-app-text">{title}</h2>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-app-muted">
                {subtitleFor(location, folders, collections)}
              </p>
            </div>
            <span className="rounded-full border border-app-border/10 bg-app-card/50 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-app-subtle">
              {loading ? 'Loading' : searching && serverActive ? 'Searching' : `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`}
            </span>
          </div>

          {loading ? (
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${compact ? 210 : 220}px, 1fr))` }}>
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="h-[232px] animate-pulse rounded-2xl border border-app-border/10 bg-app-card/40"
                />
              ))}
            </div>
          ) : error ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-app-border/15 bg-app-card/30 px-6 py-12 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-berry-500/10 text-app-danger">
                <AlertCircle className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-sm font-bold text-app-text">Could not load your archive</h3>
              <p className="mt-1 max-w-sm text-[11px] text-app-muted">{error}</p>
              <button
                type="button"
                onClick={isNotes ? onRetryNotes : onRetry}
                className="mt-3 rounded-xl bg-app-text px-3 py-1.5 text-[11px] font-semibold text-app-bg">
                Try again
              </button>
            </div>
          ) : isNotes ? (
            notes.length ? (
              <div
                className="grid gap-3"
                style={{ gridTemplateColumns: view === 'list' ? 'minmax(0, 1fr)' : `repeat(auto-fill, minmax(${compact ? 210 : 230}px, 1fr))` }}>
                {notes.slice(0, limit).map((note) => {
                  const resource = note.resourceId ? resourceById.get(note.resourceId) : undefined;
                  const folder = folders.find((item) => item.id === resource?.folderId);
                  return (
                    <div key={note.id} data-arcivo-note={note.id} className="relative min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenNote(note.id)}
                      style={{
                        borderTopColor: folder?.color ?? 'rgb(var(--app-accent) / 0.5)',
                      }}
                      className="finder-card finder-note group flex h-full w-full min-w-0 flex-col break-words rounded-2xl border border-app-border/10 border-t-2 bg-app-card/85 p-3.5 text-left">
                      <div className="flex items-center justify-between gap-2 pr-16">
                        <span className="flex min-w-0 items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-app-subtle">
                          <SymbolIcon accent icon={FolderIcon} folderId={folder?.id} color={folder?.color} size={15} />
                          <span className="truncate">{note.resourceId ? folder?.name ?? 'Unfiled' : 'Notebook'}</span>
                        </span>
                        <AppIcon name="notes" size={16} />
                      </div>
                      <h4 className="mt-2.5 line-clamp-2 text-[13px] font-bold leading-snug text-app-text transition-colors group-hover:text-app-accent">
                        {note.title || 'Untitled note'}
                      </h4>
                      <p className="mt-1.5 line-clamp-4 whitespace-pre-line text-[11px] leading-relaxed text-app-muted">
                        {note.contentMarkdown || 'Empty note'}
                      </p>
                      <div className="mt-3 flex items-center justify-between border-t border-app-border/10 pt-2 text-[9.5px] text-app-subtle">
                        <span className="truncate">{resource?.title ?? note.resource?.title ?? 'Standalone note'}</span>
                        <span className="shrink-0">
                          {timeAgo(note.updatedAt)}
                        </span>
                      </div>
                    </button>
                    <div className="absolute right-2 top-2 flex items-center gap-1">
                      <FridayButton small target={{ type: 'note', id: note.id, title: note.title }}/>
                      <ItemMenuButton title={note.title || 'Untitled note'} />
                    </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <FinderEmpty
                icon={StickyNote}
                title={hasNarrowing ? 'No notes match that search' : 'No notes yet'}
                body={
                  hasNarrowing
                    ? 'Try a different word or clear filters to see every note.'
                    : emptyCopy(location)
                }
                actionLabel={hasNarrowing ? 'Clear search' : 'New Note'}
                onAction={() => (hasNarrowing ? clearAll() : onOpenNote())}
              />
            )
          ) : visible.length ? (
            <div
              className={view === 'grid' ? 'grid gap-3' : 'space-y-1.5'}
              style={view === 'grid' ? {
                gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${compact ? 210 : 218}px), 1fr))`,
              } : undefined}>
              {visible.slice(0, limit).map(resource => (
                <div
                  key={resource.id}
                  className="min-w-0"
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/arcivo-resource', resource.id);
                    event.dataTransfer.setData('text/plain', resource.id);
                  }}>
                  <ResourceCard
                    resource={resource}
                    folder={folderById.get(resource.folderId)}
                    age={timeAgo(resource.createdAt)}
                    variant={view}
                    {...cardActions}
                  />
                </div>
              ))}
            </div>
          ) : (
            <FinderEmpty
              icon={hasNarrowing ? Search
                : location.type === 'smart' ? smartItems.find(item => item.id === location.id)?.icon ?? Sparkles
                : location.type === 'collection' ? Layers
                : location.type === 'folder' ? FolderIcon : kindMeta[location.id].icon}
              title={hasNarrowing ? 'Nothing matches that search' : emptyTitle(location)}
              body={
                hasNarrowing
                  ? 'Try a shorter word, a different tag, or clear the filters. Search looks through titles, tags, notes and URLs.'
                  : currentCollection?.rules ? 'Edit the rules or archive a matching save.' : emptyCopy(location)
              }
              actionLabel={hasNarrowing ? 'Clear search' : 'New Save'}
              onAction={() => (hasNarrowing ? clearAll() : onNewSave(currentFolder?.id))}
            />
          )}
          {hasMore && (
            <button
              type="button"
              ref={moreButton}
              className="mt-3 w-full rounded-lg py-2 text-xs font-medium text-app-accent hover:bg-app-accent/10"
              onClick={() => setLimit(limit + RESULT_BATCH)}>
              Show more
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-app-border/10 px-3.5 py-1.5 text-[9.5px] font-medium text-app-subtle">
          <span className="truncate">
            {itemCount} {itemCount === 1 ? 'item' : 'items'} · {title}
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-sage-500" />
            Chrome extension connected
          </span>
        </div>
        </>}
      </div>
    </div>
  );
}

function FilterPill({
  label,
  color,
  onRemove,
}: {
  label: string;
  color?: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-app-accent/25 bg-app-accent/10 py-0.5 pl-2 pr-1 text-[10px] font-semibold text-app-accent">
      {color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />}
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label} filter`}
        className="rounded-full p-0.5 transition-colors hover:bg-app-accent/20">
        <X className="h-2.5 w-2.5" />
      </button>
    </span>
  );
}

function SidebarGroup({
  label,
  action,
  children,
}: {
  label: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between px-1.5 pb-1">
        <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-app-subtle">{label}</span>
        {action}
      </div>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function SidebarRow({
  active,
  icon: Icon,
  label,
  count,
  folderId,
  color,
  appIcon,
  onClick,
  onDragOver,
  onDragLeave,
  onDrop,
  onContextMenu,
  dropActive = false,
}: {
  active: boolean;
  icon: LucideIcon;
  label: string;
  count?: number;
  folderId?: string;
  color?: string;
  appIcon?: IconName;
  onClick: () => void;
  onDragOver?: React.DragEventHandler<HTMLButtonElement>;
  onDragLeave?: React.DragEventHandler<HTMLButtonElement>;
  onDrop?: React.DragEventHandler<HTMLButtonElement>;
  onContextMenu?: React.MouseEventHandler<HTMLButtonElement>;
  dropActive?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onContextMenu={onContextMenu}
      aria-current={active ? 'page' : undefined}
      className={`finder-row flex w-full items-center gap-2 rounded-lg px-2 py-[5px] text-left text-[11.5px] font-medium transition-colors ${
        dropActive ? 'bg-app-accent/20 ring-1 ring-app-accent/50 text-app-accent' :
        active
          ? 'bg-app-accent/12 text-app-accent'
          : 'text-app-muted hover:bg-app-hover/5 hover:text-app-text'
      }`}>
      <SymbolIcon accent icon={Icon} folderId={folderId} app={appIcon} size={16} color={color} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className={`text-[9.5px] tabular-nums ${active ? 'text-app-accent' : 'text-app-subtle'}`}>
        {count}
      </span>
    </button>
  );
}

function FinderEmpty({
  icon: Icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="mt-2 flex flex-col items-center justify-center rounded-2xl border border-dashed border-app-border/15 bg-app-card/30 px-6 py-12 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-app-border/10 bg-app-panel/70 text-app-accent shadow-sm">
        <SymbolIcon accent icon={Icon} size={30} />
      </span>
      <h3 className="mt-3 text-sm font-bold text-app-text">{title}</h3>
      <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-app-muted">{body}</p>
      <button
        type="button"
        onClick={onAction}
        className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-app-text px-3.5 py-1.5 text-[11px] font-semibold text-app-bg transition-transform hover:-translate-y-0.5">
        <Plus className="h-3 w-3" /> {actionLabel}
      </button>
    </div>
  );
}
