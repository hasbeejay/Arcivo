import { FridayWindow } from './FridayWindow';
import { ItemMenus } from './ItemMenu';
import { Friday, Tools, type Tool } from './Friday';
import { KnowledgeGraph, RuleEditor, matchingIds } from './Discovery';
import { useNotebook } from './useNotebook';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDownAZ,
  CheckCircle2,
  Folder as FolderIcon,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuthStore } from '../store/auth';
import { useTheme } from '../hooks/useTheme';
import { useAppearance } from '../hooks/useAppearance';
import { SaveModal, type SaveDraft } from '../components/workspace/SaveModal';
import { ResourceDrawer } from '../components/workspace/ResourceDrawer';
import {
  folderPalette,
  type WorkspaceCollection,
  type WorkspaceFolder,
  type WorkspaceResource,
  type WorkspaceTag,
} from '../data/workspace';
import { apiErrorMessage } from '../lib/api';
import {
  addCollectionItem,
  createCollection as createCollectionRequest,
  createFolder as createFolderRequest,
  createResource,
  createTag as createTagRequest,
  deleteResource,
  deleteCollection as deleteCollectionRequest,
  deleteFolder as deleteFolderRequest,
  deleteTag as deleteTagRequest,
  fetchTags,
  fetchWorkspace,
  queryResources,
  refreshResourceMetadata,
  removeCollectionItem,
  updateCollection as updateCollectionRequest,
  updateFolder as updateFolderRequest,
  updateResource,
  updateTag as updateTagRequest,
} from '../lib/resources';
import { COMPACT_BREAKPOINT, isCompactViewport, useWindows } from './useWindows';
import { Window } from './Window';
import { Finder } from './Finder';
import { Dock } from './Dock';
import { MenuBar } from './MenuBar';
import { DesktopIcons } from './DesktopIcons';
import { Spotlight } from './Spotlight';
import { SettingsWindow } from './SettingsWindow';
import { NotesWindow } from './NotesWindow';
import { ContextMenu, type ContextMenuEntry } from './ContextMenu';
import type { FinderLocation } from './types';

interface Toast {
  title: string;
  body: string;
  tone: 'success' | 'error';
}

export default function Desktop() {
  const { isDark, toggleTheme } = useTheme();
  const { accent, setAccent, wallpaper, setWallpaper, customWallpaper, setCustomWallpaper } =
    useAppearance();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const changePassword = useAuthStore((state) => state.changePassword);

  const [resources, setResources] = useState<WorkspaceResource[]>([]);
  const [folders, setFolders] = useState<WorkspaceFolder[]>([]);
  const [tags, setTags] = useState<WorkspaceTag[]>([]);
  const [tool, setTool] = useState<Tool | null>(null);
  const [storedCollections, setCollections] = useState<WorkspaceCollection[]>([]);
  const collections = useMemo(() => storedCollections.map(c => {
    if (!c.rules) return c;
    const resourceIds = matchingIds(c.rules, resources, tags);
    return { ...c, resourceIds, count: resourceIds.length };
  }), [storedCollections, resources, tags]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [compact, setCompact] = useState(isCompactViewport);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveFolderId, setSaveFolderId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [desktopMenu, setDesktopMenu] = useState<{ x: number; y: number } | null>(null);
  const [folderMenu, setFolderMenu] = useState<{
    folder: WorkspaceFolder;
    x: number;
    y: number;
  } | null>(null);
  const [collectionMenu, setCollectionMenu] = useState<{
    collection: WorkspaceCollection;
    x: number;
    y: number;
  } | null>(null);
  const [layoutCommand, setLayoutCommand] = useState<{
    kind: 'sort' | 'reset';
    seq: number;
  } | null>(null);
  const [dialog, setDialog] = useState<{
    mode: 'rename' | 'delete';
    kind: 'folder' | 'collection';
    id: string;
    name: string;
  } | null>(null);
  const [dialogName, setDialogName] = useState('');
  const [dialogBusy, setDialogBusy] = useState(false);

  const toastTimer = useRef<number | null>(null);
  const autoOpened = useRef(false);
  const compactRef = useRef(compact);

  const {
    windows,
    activeWindow,
    activeId: focusedWindowId,
    openFinder,
    newFinderWindow,
    openSettings,
    openNotes,
    openFriday,
    focus,
    close,
    minimize,
    restore,
    toggleZoom,
    navigate,
    setBounds,
    refit,
  } = useWindows({ folders, collections });

  useEffect(() => {
    let cancelled = false;
    setLoadState('loading');
    setLoadError('');

    fetchWorkspace()
      .then((snapshot) => {
        if (cancelled) return;
        setResources(snapshot.resources);
        setFolders(snapshot.folders);
        setTags(snapshot.tags);
        setCollections(snapshot.collections);
        setLoadState('ready');
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(apiErrorMessage(error));
        setLoadState('error');
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (autoOpened.current) return;
    autoOpened.current = true;
    openFinder({ type: 'smart', id: 'all' });
  }, [openFinder]);

  useEffect(() => {
    let frame = 0;
    const handleResize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const nextCompact = window.innerWidth < COMPACT_BREAKPOINT;
        const changed = nextCompact !== compactRef.current;
        compactRef.current = nextCompact;
        setCompact(nextCompact);
        refit(changed ? (nextCompact ? 'compact' : 'desktop') : undefined);
      });
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.cancelAnimationFrame(frame);
    };
  }, [refit]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const notify = (title: string, body: string, tone: 'success' | 'error' = 'success') => {
    setToast({ title, body, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3400);
  };

  const openSave = (folderId?: string) => {
    setSaveFolderId(folderId ?? null);
    setSaveOpen(true);
  };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (activeId) return;
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;

      if (event.key.toLowerCase() === 'k' || event.code === 'Space') {
        event.preventDefault();
        setSpotlightOpen((open) => !open);
        return;
      }
      if (event.key.toLowerCase() === 'n') {
        event.preventDefault();
        openSave();
        return;
      }
      if (event.key === ',') {
        event.preventDefault();
        openSettings();
        return;
      }
      if (event.key.toLowerCase() === 'w') {
        event.preventDefault();
        if (focusedWindowId) close(focusedWindowId);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeId, close, focusedWindowId, openSettings]);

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

  const [notesRevision, setNotesRevision] = useState(0);
  const notebook = useNotebook(notesRevision, saved => {
    // Relinks and deletions may reveal a different linked note. Ordinary autosaves
    // already return the latest note, so leave the rest of the archive mounted.
    if (!saved) {
      setReloadKey(key => key + 1);
      return;
    }
    setResources(items => items.map(item => item.id === saved.resourceId
      ? { ...item, note: { title: saved.title, body: saved.contentMarkdown, updatedAt: saved.updatedAt } }
      : item));
  });

  const openFinderNote = async (id?: string) => {
    if (notebook.busy || notebook.loading) return;
    await notebook.navigate(id ? 'select' : 'create', id);
    openNotes();
  };

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const recentSince = now - 7 * 24 * 60 * 60 * 1000;
  const counts = useMemo(() => {
    return {
      all: resources.length,
      liked: resources.filter((resource) => resource.isFavorite).length,
      recent: resources.filter((resource) => new Date(resource.createdAt).getTime() >= recentSince).length,
      notes: notebook.notes.length,
      folders: folders.length,
    };
  }, [folders, resources, notebook.notes.length, recentSince]);

  const activeResource = resources.find((resource) => resource.id === activeId) ?? null;
  const activeFolder = activeResource
    ? folders.find((folder) => folder.id === activeResource.folderId)
    : undefined;

  const activeApp = activeWindow?.app ?? null;

  const navigateFinder = (location: FinderLocation) => {
    const finder =
      windows.find(
        (item) => item.id === focusedWindowId && item.app === 'finder' && !item.minimized,
      ) ??
      [...windows]
        .filter((item) => item.app === 'finder' && !item.minimized)
        .sort((a, b) => b.z - a.z)[0];
    if (finder) navigate(finder.id, location);
    else newFinderWindow(location);
  };

  const openNewFinder = (location?: FinderLocation) => {
    if (location) newFinderWindow(location);
    else openFinder();
  };

  const handleToggleFavorite = async (id: string) => {
    const resource = resources.find((item) => item.id === id);
    if (!resource) return;

    const nextFavorite = !resource.isFavorite;
    setResources((current) =>
      current.map((item) => (item.id === id ? { ...item, isFavorite: nextFavorite } : item)),
    );
    notify(
      nextFavorite ? 'Added to Liked' : 'Removed from Liked',
      resource.title,
      'success',
    );

    try {
      await updateResource(id, { isFavorite: nextFavorite });
    } catch (error) {
      setResources((current) =>
        current.map((item) =>
          item.id === id ? { ...item, isFavorite: resource.isFavorite } : item,
        ),
      );
      notify('Could not update favorite', apiErrorMessage(error), 'error');
    }
  };


  // Only merge new saves. A delayed response must not overwrite local edits.
  useEffect(() => {
    if (loadState !== 'ready') return;
    let cancelled = false;
    let timer: number;
    const sync = () => {
      if (document.hidden) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        try {
          const latest = await queryResources({ sort: 'newest' });
          if (cancelled) return;
          const ids = new Set(resources.map(item => item.id));
          const added = latest.filter(item => !ids.has(item.id));
          if (!added.length) return;
          if (added.some(item => item.note)) setNotesRevision(value => value + 1);
          setResources(current => [...added.filter(a => !current.some(r => r.id === a.id)), ...current]);
          void fetchTags().then(setTags).catch(() => {});
          notify(added.length === 1 ? 'New save' : `${added.length} new saves`, added[0].title);
        } catch {
          // Keep the current workspace available until the next focus event.
        }
      }, 200);
    };
    window.addEventListener('focus', sync);
    window.addEventListener('arcivo:saved', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener('focus', sync);
      window.removeEventListener('arcivo:saved', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [loadState, resources]);

  const handleSave = async (draft: SaveDraft) => {
    const folder = folders.find((item) => item.id === draft.folderId) ?? folders[0];
    const created = await createResource({
      url: draft.url,
      folderId: draft.folderId || folder?.id,
      tags: draft.tags,
      note: draft.note,
    });

    setResources((current) => [created, ...current.filter(r => r.id !== created.id)]);
    if (draft.note) setNotesRevision(v => v + 1);
    if (folder) navigateFinder({ type: 'folder', id: folder.id });
    else navigateFinder({ type: 'smart', id: 'all' });
    notify(`Saved to ${folder?.name ?? 'your archive'}`, created.title);
    try {
      setTags(await fetchTags());
    } catch {
      // Tag list refresh is best-effort; the save itself succeeded.
    }
  };

  const handleRefreshMetadata = async (id: string) => {
    try {
      const updated = await refreshResourceMetadata(id);
      setResources((current) =>
        current.map((resource) => (resource.id === id ? updated : resource)),
      );
      if (updated.note) setNotesRevision(value => value + 1);
      notify('Metadata refreshed', updated.title, 'success');
    } catch (error) {
      notify('Could not refresh metadata', apiErrorMessage(error), 'error');
      throw error;
    }
  };

  const handleCreateFolder = async (name: string) => {
    try {
      const folder = await createFolderRequest({
        name,
        color: folderPalette[folders.length % folderPalette.length],
      });
      setFolders((current) => [...current, folder]);
      navigateFinder({ type: 'folder', id: folder.id });
      notify('Folder created', name);
    } catch (error) {
      notify('Could not create folder', apiErrorMessage(error), 'error');
    }
  };

  const handleCreateCollection = async (name: string) => {
    try {
      const collection = await createCollectionRequest({
        name,
        color: folderPalette[collections.length % folderPalette.length],
      });
      setCollections((current) => [...current, collection]);
      navigateFinder({ type: 'collection', id: collection.id });
      notify('Collection created', name);
    } catch (error) {
      notify('Could not create collection', apiErrorMessage(error), 'error');
    }
  };

  const pendingMemberships = useRef(new Set<string>());
  const changeMembership = async (collectionId: string, resourceId: string, add: boolean) => {
    const collection = collections.find(item => item.id === collectionId);
    const resource = resources.find(item => item.id === resourceId);
    if (!collection || !resource) return;
    if (collection.rules) {
      notify('Smart collection', 'Edit the rules to change which saves appear here.');
      return;
    }
    const key = collectionId + ':' + resourceId;
    if (pendingMemberships.current.has(key)) {
      notify('Collection update in progress', 'Please try again once this save finishes syncing.');
      return;
    }
    if (collection.resourceIds.includes(resourceId) === add) {
      if (add) notify('Already in collection', `${resource.title} is in ${collection.name}.`);
      return;
    }

    // Apply only this membership so concurrent edits and renames survive failures.
    const apply = (present: boolean) => setCollections(items => items.map(item => {
      if (item.id !== collectionId || item.resourceIds.includes(resourceId) === present) return item;
      const resourceIds = present
        ? [...item.resourceIds, resourceId]
        : item.resourceIds.filter(id => id !== resourceId);
      return { ...item, resourceIds, count: resourceIds.length };
    }));

    pendingMemberships.current.add(key);
    apply(add);
    try {
      await (add ? addCollectionItem : removeCollectionItem)(collectionId, resourceId);
      notify(add ? 'Added to collection' : 'Removed from collection', `${resource.title} → ${collection.name}`);
    } catch (error) {
      apply(!add);
      notify(add ? 'Could not add to collection' : 'Could not remove from collection', apiErrorMessage(error), 'error');
    } finally {
      pendingMemberships.current.delete(key);
    }
  };

  const handleDropToCollection = (resourceId: string, collectionId: string) =>
    changeMembership(collectionId, resourceId, true);

  const handleRemoveFromCollection = (collectionId: string, resourceId: string) =>
    changeMembership(collectionId, resourceId, false);

  const handleCreateTag = async (input: { name: string; color?: string }) => {
    try {
      const tag = await createTagRequest(input);
      setTags((current) => [...current, tag].sort((a, b) => a.name.localeCompare(b.name)));
      notify('Tag created', tag.name);
    } catch (error) {
      notify('Could not create tag', apiErrorMessage(error), 'error');
      throw error;
    }
  };

  const handleUpdateTag = async (id: string, input: { name?: string; color?: string }) => {
    const existing = tags.find((tag) => tag.id === id);
    try {
      const updated = await updateTagRequest(id, input);
      setTags((current) =>
        current
          .map((tag) => (tag.id === id ? updated : tag))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      if (existing && input.name && existing.name !== updated.name) {
        setResources((current) =>
          current.map((resource) => ({
            ...resource,
            tags: resource.tags.map((name) => (name === existing.name ? updated.name : name)),
          })),
        );
      }
      notify('Tag updated', updated.name);
    } catch (error) {
      notify('Could not update tag', apiErrorMessage(error), 'error');
      throw error;
    }
  };

  const handleDeleteTag = async (id: string) => {
    const existing = tags.find((tag) => tag.id === id);
    try {
      await deleteTagRequest(id);
      setTags((current) => current.filter((tag) => tag.id !== id));
      if (existing) {
        setResources((current) =>
          current.map((resource) => ({
            ...resource,
            tags: resource.tags.filter((name) => name !== existing.name),
          })),
        );
      }
      notify('Tag deleted', existing?.name ?? 'Tag');
    } catch (error) {
      notify('Could not delete tag', apiErrorMessage(error), 'error');
      throw error;
    }
  };

  const handleMoveResource = async (resourceId: string, folderId: string) => {
    const resource = resources.find((item) => item.id === resourceId);
    const destination = folders.find((item) => item.id === folderId);
    if (!resource || !destination || resource.folderId === folderId) return;
    setResources((current) => current.map((item) => item.id === resourceId ? { ...item, folderId } : item));
    try {
      await updateResource(resourceId, { folderId });
      notify('Moved to folder', destination.name);
    } catch (error) {
      setResources((current) => current.map((item) => item.id === resourceId ? { ...item, folderId: resource.folderId } : item));
      notify('Could not move save', apiErrorMessage(error), 'error');
    }
  };

  const closeMenus = () => {
    setDesktopMenu(null);
    setFolderMenu(null);
    setCollectionMenu(null);
  };

  const handleDesktopContextMenu = (event: React.MouseEvent) => {
    setFolderMenu(null);
    setCollectionMenu(null);
    setDesktopMenu({ x: event.clientX, y: event.clientY });
  };

  const handleFolderContextMenu = (folder: WorkspaceFolder, event: React.MouseEvent) => {
    setDesktopMenu(null);
    setCollectionMenu(null);
    setFolderMenu({ folder, x: event.clientX, y: event.clientY });
  };

  const handleCollectionContextMenu = (
    collection: WorkspaceCollection,
    event: React.MouseEvent,
  ) => {
    setDesktopMenu(null);
    setFolderMenu(null);
    setCollectionMenu({ collection, x: event.clientX, y: event.clientY });
  };

  const applyLayoutCommand = (kind: 'sort' | 'reset') => {
    setLayoutCommand({ kind, seq: Date.now() });
    notify(
      kind === 'sort' ? 'Icons arranged' : 'Icon layout reset',
      kind === 'sort' ? 'Sorted by name, right to left.' : 'Every item is back in its default spot.',
    );
  };

  const openFolderDialog = (mode: 'rename' | 'delete', folder: WorkspaceFolder) => {
    setDialog({ mode, kind: 'folder', id: folder.id, name: folder.name });
    setDialogName(folder.name);
  };

  const openCollectionDialog = (mode: 'rename' | 'delete', collection: WorkspaceCollection) => {
    setDialog({ mode, kind: 'collection', id: collection.id, name: collection.name });
    setDialogName(collection.name);
  };

  const submitDialog = async () => {
    const current = dialog;
    if (!current || dialogBusy) return;

    if (current.mode === 'rename') {
      const name = dialogName.trim();
      if (!name || name === current.name) {
        setDialog(null);
        return;
      }
      setDialogBusy(true);
      try {
        if (current.kind === 'folder') {
          const updated = await updateFolderRequest(current.id, { name });
          setFolders((items) => items.map((item) => (item.id === updated.id ? updated : item)));
          notify('Folder renamed', updated.name);
        } else {
          const updated = await updateCollectionRequest(current.id, { name });
          setCollections((items) =>
            items.map((item) => (item.id === updated.id ? updated : item)),
          );
          notify('Collection renamed', updated.name);
        }
        setDialog(null);
      } catch (error) {
        notify(
          current.kind === 'folder' ? 'Could not rename folder' : 'Could not rename collection',
          apiErrorMessage(error),
          'error',
        );
      } finally {
        setDialogBusy(false);
      }
      return;
    }

    setDialogBusy(true);
    try {
      if (current.kind === 'folder') {
        await deleteFolderRequest(current.id);
        setFolders((items) => items.filter((item) => item.id !== current.id));
        setResources((items) =>
          items.map((item) => (item.folderId === current.id ? { ...item, folderId: '' } : item)),
        );
        notify('Folder deleted', current.name);
      } else {
        await deleteCollectionRequest(current.id);
        setCollections((items) => items.filter((item) => item.id !== current.id));
        notify('Collection deleted', current.name);
      }
      setDialog(null);
    } catch (error) {
      notify(
        current.kind === 'folder' ? 'Could not delete folder' : 'Could not delete collection',
        apiErrorMessage(error),
        'error',
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const desktopMenuItems: ContextMenuEntry[] = [
    {
      id: 'sort-icons',
      label: 'Arrange icons by name',
      icon: ArrowDownAZ,
      onSelect: () => applyLayoutCommand('sort'),
    },
    {
      id: 'reset-icons',
      label: 'Reset icon positions',
      icon: RotateCcw,
      onSelect: () => applyLayoutCommand('reset'),
    },
    { type: 'divider' },
    {
      id: 'new-folder',
      label: 'New folder…',
      icon: Plus,
      shortcut: '⌘N',
      onSelect: () => openSave(),
    },
    {
      id: 'sync',
      label: 'Sync archive',
      icon: Sparkles,
      onSelect: () => refresh(),
    },
    { type: 'divider' },
    {
      id: 'wallpaper',
      label: 'Wallpaper & accent…',
      icon: ImageIcon,
      onSelect: () => openSettings(),
    },
  ];

  const folderMenuItems: ContextMenuEntry[] = folderMenu
    ? [
        {
          id: 'open-folder',
          label: 'Open folder',
          icon: FolderIcon,
          onSelect: () => newFinderWindow({ type: 'folder', id: folderMenu.folder.id }),
        },
        {
          id: 'friday-folder', label: 'Open with FRIDAY', icon: Sparkles,
          onSelect: () => setTool({ type: 'friday', target: {
            type: 'folder', id: folderMenu.folder.id, title: folderMenu.folder.name,
          } }),
        },
        { type: 'divider' },
        {
          id: 'rename-folder',
          label: 'Rename…',
          icon: Pencil,
          onSelect: () => openFolderDialog('rename', folderMenu.folder),
        },
        {
          id: 'delete-folder',
          label: 'Delete folder',
          icon: Trash2,
          danger: true,
          onSelect: () => openFolderDialog('delete', folderMenu.folder),
        },
      ]
    : [];

  const collectionMenuItems: ContextMenuEntry[] = collectionMenu
    ? [
        {
          id: 'open-collection',
          label: 'Open collection',
          icon: Layers,
          onSelect: () =>
            newFinderWindow({ type: 'collection', id: collectionMenu.collection.id }),
        },
        {
          id: 'friday-collection', label: 'Open with FRIDAY', icon: Sparkles,
          onSelect: () => setTool({ type: 'friday', target: {
            type: 'collection', id: collectionMenu.collection.id, title: collectionMenu.collection.name,
          } }),
        },
        { type: 'divider' },
        {
          id: 'rename-collection',
          label: 'Rename…',
          icon: Pencil,
          onSelect: () => openCollectionDialog('rename', collectionMenu.collection),
        },
        {
          id: 'delete-collection',
          label: 'Delete collection',
          icon: Trash2,
          danger: true,
          onSelect: () => openCollectionDialog('delete', collectionMenu.collection),
        },
      ]
    : [];

  const refresh = () => {
    setReloadKey((key) => key + 1);
    setNotesRevision(value => value + 1);
    notify('Syncing archive', 'Pulling the latest from your Chrome extension.');
  };

  const closeActiveWindow = () => {
    if (focusedWindowId) close(focusedWindowId);
  };

  const openAccount = () => {
    openSettings();
  };

  return (
    <Tools.Provider value={setTool}>
    <ItemMenus resources={resources} notes={notebook.notes} openSave={setActiveId}
      openNote={openFinderNote} favorite={handleToggleFavorite}>
    <div className="relative h-screen w-screen select-none overflow-hidden bg-app-bg text-app-text">
      <div
        aria-hidden="true"
        data-wallpaper={wallpaper}
        style={
          wallpaper === 'custom' && customWallpaper
            ? {
                backgroundImage: `url(${customWallpaper})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
              }
            : undefined
        }
        className="desktop-wallpaper pointer-events-none absolute inset-0">
        <span className="desktop-orb desktop-orb-sage" />
        <span className="desktop-orb desktop-orb-cream" />
        <span className="desktop-orb desktop-orb-coral" />
        <span className="desktop-grid" />
      </div>

      <MenuBar
        activeApp={activeApp}
        activeTitle={activeWindow?.title ?? 'Arcivo Desktop'}
        compact={compact}
        isDark={isDark}
        folders={folders}
        user={user}
        resourceCount={resources.length}
        onOpenFinder={openNewFinder}
        onOpenNotes={openNotes}
        onNewSave={() => openSave()}
        onSettings={() => openSettings()}
        onOpenAccount={openAccount}
        onToggleTheme={toggleTheme}
        onLogout={logout}
        onCloseActive={closeActiveWindow}
        onRefresh={refresh}
        onSpotlight={() => setSpotlightOpen(true)}
        onAbout={() => notify('Arcivo Desktop', 'Everything worth keeping, organized like a desktop.')}
      />

      {!compact && (
        <DesktopIcons
          folders={folders}
          counts={counts}
          folderCounts={folderCounts}
          layoutCommand={layoutCommand}
          onOpenFinder={openNewFinder}
          onOpenNotes={openNotes}
          onMoveResource={(resourceId, folderId) => void handleMoveResource(resourceId, folderId)}
          onDesktopContextMenu={handleDesktopContextMenu}
          onFolderContextMenu={handleFolderContextMenu}
        />
      )}

      <div className="pointer-events-none absolute inset-0 z-10">
        <AnimatePresence>
          {windows.map((item) => (
            <Window
              key={item.id}
              windowState={item}
              active={focusedWindowId === item.id}
              compact={compact}
              onFocus={focus}
              onClose={close}
              onMinimize={minimize}
              onToggleZoom={toggleZoom}
              onBoundsChange={setBounds}>
              {item.app === 'finder' ? (
                <Finder
                  location={item.finder ?? { type: 'smart', id: 'all' }}
                  navigationKey={item.finderKey}
                  recentSince={recentSince}
                  notes={notebook.notes}
                  notesLoading={notebook.loading}
                  notesError={notebook.loadError}
                  onRetryNotes={notebook.load}
                  onOpenNote={openFinderNote}
                  resources={resources}
                  folders={folders}
                  tags={tags}
                  collections={collections}
                  loading={loadState === 'loading'}
                  error={loadState === 'error' ? loadError : ''}
                  compact={compact}
                  onNavigate={(location) => navigate(item.id, location)}
                  onRetry={() => setReloadKey((key) => key + 1)}
                  onOpenResource={setActiveId}
                  onToggleFavorite={(id) => void handleToggleFavorite(id)}
                  onNewSave={openSave}
                  onCreateFolder={handleCreateFolder}
                  onMoveResource={handleMoveResource}
                  onFolderContextMenu={handleFolderContextMenu}
                  onCreateCollection={handleCreateCollection}
                  onCollectionContextMenu={handleCollectionContextMenu}
                  onDropToCollection={(resourceId, collectionId) =>
                    void handleDropToCollection(resourceId, collectionId)
                  }
                  onRemoveFromCollection={(collectionId, resourceId) =>
                    void handleRemoveFromCollection(collectionId, resourceId)
                  }
                  onSearchResources={queryResources}
                />
              ) : item.app === 'friday' ? (
                <FridayWindow resources={resources} notes={notebook.notes} folders={folders}
                  collections={collections} flush={notebook.flush} />
              ) : item.app === 'notes' ? (
                <NotesWindow
                  notebook={notebook}
                  resources={resources}
                  userId={user?.id ?? ''}
                  compact={compact}
                  onOpenResource={setActiveId}
                />
              ) : (
                <SettingsWindow
                  user={user}
                  isDark={isDark}
                  compact={compact}
                  accent={accent}
                  wallpaper={wallpaper}
                  customWallpaper={customWallpaper}
                  counts={{
                    resources: counts.all,
                    folders: counts.folders,
                    favorites: counts.liked,
                    notes: counts.notes,
                  }}
                  onAccentChange={setAccent}
                  onWallpaperChange={setWallpaper}
                  onCustomWallpaperChange={setCustomWallpaper}
                  onUpdateProfile={updateProfile}
                  onChangePassword={changePassword}
                  onToggleTheme={toggleTheme}
                  onLogout={logout}
                  onRefresh={refresh}
                  onOpenFinder={openNewFinder}
                  onNewSave={() => openSave()}
                  tags={tags}
                  onCreateTag={handleCreateTag}
                  onUpdateTag={handleUpdateTag}
                  onDeleteTag={handleDeleteTag}
                />
              )}
            </Window>
          ))}
        </AnimatePresence>
      </div>

      <Dock
        onOpenFriday={openFriday}
        compact={compact}
        windows={windows}
        onOpenFinder={openNewFinder}
        onOpenSettings={() => openSettings()}
        onOpenNotes={openNotes}
        onOpenSpotlight={() => setSpotlightOpen(true)}
        onNewSave={() => openSave()}
        onNewNote={() => void openFinderNote()}
        fridayAction={item => {
          const location = item.finder;
          const target = item.app === 'notes' && notebook.selected
            ? { type: 'note' as const, id: notebook.selected.id, title: notebook.selected.title }
            : item.app === 'finder' && (location?.type === 'folder' || location?.type === 'collection')
              ? { type: location.type, id: location.id, title: item.title }
              : undefined;
          if (target) return { title: target.title, run: () => setTool({ type: 'friday', target }) };
        }}
        onToggleTheme={toggleTheme}
        onCloseWindow={close}
        onMinimizeWindow={minimize}
        onRestoreWindow={restore}
      />

      <Spotlight
        onFriday={openFriday}
        open={spotlightOpen}
        isDark={isDark}
        resources={resources}
        folders={folders}
        onClose={() => setSpotlightOpen(false)}
        onNavigate={(location) => newFinderWindow(location)}
        onOpenResource={setActiveId}
        onNewSave={() => openSave()}
        notes={notebook.notes}
        collections={collections}
        onOpenNote={openFinderNote}
        onNotes={openNotes}
        onSettings={() => openSettings()}
        onToggleTheme={toggleTheme}
      />

      {desktopMenu && (
        <ContextMenu
          x={desktopMenu.x}
          y={desktopMenu.y}
          items={desktopMenuItems}
          onClose={closeMenus}
        />
      )}

      {folderMenu && (
        <ContextMenu
          x={folderMenu.x}
          y={folderMenu.y}
          items={folderMenuItems}
          onClose={closeMenus}
        />
      )}

      {collectionMenu && (
        <ContextMenu
          x={collectionMenu.x}
          y={collectionMenu.y}
          items={collectionMenuItems}
          onClose={closeMenus}
        />
      )}

      <AnimatePresence>
        {dialog && (
          <motion.div
            key="item-dialog"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-auto absolute inset-0 z-[110] flex items-center justify-center bg-app-ink/30 p-4 backdrop-blur-[2px]"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget && !dialogBusy) setDialog(null);
            }}>
            <motion.form
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onSubmit={(event) => {
                event.preventDefault();
                void submitDialog();
              }}
              className="w-[min(360px,calc(100vw-32px))] rounded-2xl border border-app-border/15 bg-app-panel p-4 shadow-2xl">
              <div className="flex items-start gap-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    dialog.mode === 'delete'
                      ? 'bg-brand-berry-500/15 text-brand-berry-600 dark:text-brand-coral-300'
                      : 'bg-app-accent/15 text-app-accent'
                  }`}>
                  {dialog.mode === 'delete' ? (
                    <Trash2 className="h-4 w-4" />
                  ) : (
                    <Pencil className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[13px] font-bold text-app-text">
                    {dialog.mode === 'delete'
                      ? dialog.kind === 'folder'
                        ? 'Delete this folder?'
                        : 'Delete this collection?'
                      : dialog.kind === 'folder'
                        ? 'Rename folder'
                        : 'Rename collection'}
                  </h3>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-app-muted">
                    {dialog.mode === 'delete'
                      ? dialog.kind === 'folder'
                        ? `“${dialog.name}” will be removed. Saves inside it stay in your archive.`
                        : `“${dialog.name}” will be removed. The saves themselves stay in your archive.`
                      : dialog.kind === 'folder'
                        ? 'Give this folder a name that fits what you keep in it.'
                        : 'Choose a name that describes this collection.'}
                  </p>
                </div>
              </div>

              {dialog.mode === 'rename' && (
                <input
                  autoFocus
                  value={dialogName}
                  onChange={(event) => setDialogName(event.target.value)}
                  maxLength={60}
                  aria-label="Name"
                  className="mt-3 w-full rounded-lg border border-app-border/15 bg-app-card/70 px-2.5 py-2 text-[11.5px] font-medium text-app-text outline-none focus:border-app-accent/50"
                />
              )}

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={dialogBusy}
                  onClick={() => setDialog(null)}
                  className="rounded-lg border border-app-border/15 px-2.5 py-1.5 text-[11px] font-semibold text-app-muted transition-colors hover:bg-app-hover/5 disabled:opacity-50">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    dialogBusy ||
                    (dialog.mode === 'rename' && dialogName.trim().length === 0)
                  }
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-white transition-transform disabled:opacity-50 ${
                    dialog.mode === 'delete'
                      ? 'bg-brand-berry-500 hover:-translate-y-0.5'
                      : 'bg-app-accent hover:-translate-y-0.5'
                  }`}>
                  {dialogBusy
                    ? 'Working…'
                    : dialog.mode === 'delete'
                      ? 'Delete'
                      : 'Save name'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <ResourceDrawer
        resource={activeResource}
        folder={activeFolder}
        folders={folders}
        onUpdate={async (id, changes) => {
          const updated = await updateResource(id, changes);
          setResources(list => list.map(r => r.id === id ? updated : r));
          if (changes.tags) void fetchTags().then(setTags).catch(() => {});
          setNotesRevision(v => v + 1);
          notify('Changes saved', updated.title);
        }}
        onDelete={async id => {
          await deleteResource(id);
          setActiveId(null);
          setResources(list => list.filter(r => r.id !== id));
          setCollections(list => list.map(c => {
            const resourceIds = c.resourceIds.filter(item => item !== id);
            return { ...c, resourceIds, count: resourceIds.length };
          }));
          setNotesRevision(v => v + 1);
          void fetchTags().then(setTags).catch(() => {});
          notify('Removed from archive', activeResource?.title ?? '');
        }}
        onClose={() => setActiveId(null)}
        onToggleFavorite={(id) => void handleToggleFavorite(id)}
        onRefreshMetadata={handleRefreshMetadata}
      />

      <SaveModal
        onExisting={id => {
          if (!resources.some(item => item.id === id)) setReloadKey(key => key + 1);
          setActiveId(id);
        }}
        open={saveOpen}
        folders={folders}
        defaultFolderId={saveFolderId}
        onClose={() => setSaveOpen(false)}
        onSave={handleSave}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            key="toast"
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className={`pointer-events-auto absolute top-9 z-[100] flex w-[min(380px,calc(100vw-24px))] items-start gap-2.5 rounded-xl border border-app-border/12 bg-app-panel/95 px-3 py-2.5 shadow-2xl backdrop-blur-2xl ${
              compact ? 'left-1/2 -translate-x-1/2' : 'right-3'
            }`}>
            <span
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                toast.tone === 'success'
                  ? 'bg-brand-sage-500/15 text-brand-sage-700 dark:text-brand-sage-300'
                  : 'bg-brand-berry-500/15 text-brand-berry-600 dark:text-brand-coral-300'
              }`}>
              {toast.tone === 'success' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-bold text-app-text">{toast.title}</p>
              <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-relaxed text-app-muted">{toast.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded-md p-0.5 text-app-subtle transition-colors hover:text-app-text">
              <X className="h-3 w-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none absolute bottom-24 left-4 z-0 hidden items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-app-subtle/70 lg:flex">
        <Sparkles className="h-3 w-3" />
        <span>{resources.length} saves in Arcivo</span>
      </div>

      {loadState === 'error' && (
        <div className="pointer-events-none absolute left-4 top-12 z-20 flex max-w-xs items-start gap-2 rounded-xl border border-brand-berry-500/25 bg-app-panel/90 px-2.5 py-2 text-[10.5px] text-app-muted shadow-lg backdrop-blur-xl">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-berry-600 dark:text-brand-coral-300" />
          <span>
            <strong className="block font-semibold text-app-text">Archive sync paused</strong>
            {loadError || 'Could not reach the Arcivo API.'}
          </span>
        </div>
      )}

      {tool?.type === 'friday' && <Friday target={tool.target} flush={notebook.flush}
        collections={collections.filter(c => {
          const ids = new Set(c.resourceIds);
          return resources.some(r => r.folderId === tool.target.id && ids.has(r.id));
        })} close={() => setTool(null)} />}
      {tool?.type === 'graph' && <KnowledgeGraph resources={resources} notes={notebook.notes}
        tags={tags} close={() => setTool(null)} open={(kind,id) => {
          if (kind === 'Note') void openFinderNote(id);
          else setActiveId(id);
        }}/>}
      {tool?.type === 'smart' && <RuleEditor initial={tool} resources={resources} folders={folders}
        tags={tags} close={() => setTool(null)} save={async (name,rules) => {
          const saved = tool.collection
            ? await updateCollectionRequest(tool.collection.id, { name, rules })
            : await createCollectionRequest({ name, rules, color: '#8474db' });
          setCollections(list => tool.collection
            ? list.map(c => c.id === saved.id ? saved : c) : [...list,saved]);
          navigateFinder({ type: 'collection', id: saved.id });
        }}/>}
      <div className="sr-only" aria-live="polite">
        {activeWindow ? `${activeWindow.title} is focused` : 'Arcivo desktop'}
      </div>
    </div>
    </ItemMenus>
    </Tools.Provider>
  );
}
