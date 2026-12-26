import { isLater } from './reminders';
import { FolderPicker, FolderStyles } from './FolderIcons';
import type { FolderStyle } from '../hooks/useAppearance';
import { DesktopWidgets } from './DesktopWidgets';
import { OverviewStage } from './WindowOverview';
import { FridayWindow } from './FridayWindow';
import { ItemMenus } from './ItemMenu';
import { Friday, Tools, type Tool } from './Friday';
import { KnowledgeGraph, RuleEditor, matchingIds } from './Discovery';
import { useNotebook } from './useNotebook';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDownAZ,

  Folder as FolderIcon,
  Image as ImageIcon,
  Layers,
  Palette,
  Pencil,
  FolderPlus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,

} from 'lucide-react';
import { useAuthStore } from '../store/auth';
import { useTheme } from '../hooks/useTheme';
import { isHexColor, useAppearance } from '../hooks/useAppearance';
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
import { DesktopWallpaper } from './DesktopWallpaper';
import { FolderGlyph } from './AppIcon';
import { matchesSpotlightShortcut, matchesWorkspaceShortcut } from './shortcuts';
import { Spotlight } from './Spotlight';
import { SettingsWindow, type SettingsTab } from './SettingsWindow';
import { NotesWindow } from './NotesWindow';
import { ContextMenu, type ContextMenuEntry } from './ContextMenu';
import type { FinderLocation } from './types';

import { Notifications, type Notify } from './Notifications';
import { AccountDeletionPrompt } from './AccountDeletionPrompt';
import { WelcomeTour } from './WelcomeTour';

export default function Desktop() {
  const { theme, isDark, setTheme, toggleTheme } = useTheme();
  const { accent, setAccent, wallpaper, setWallpaper, customWallpaper, setCustomWallpaper, preferences, updatePreferences } =
    useAppearance(isDark);
  const showWidgets = Object.values(preferences.widgets).some(Boolean);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const changePassword = useAuthStore((state) => state.changePassword);
  const requestAccountDeletion = useAuthStore((state) => state.requestAccountDeletion);
  const cancelAccountDeletion = useAuthStore((state) => state.cancelAccountDeletion);
  const welcomePending = useAuthStore((state) => state.welcomePending);
  const dismissWelcome = useAuthStore((state) => state.dismissWelcome);
  const deletionPending = Boolean(user?.deletionScheduledFor);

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
  const laterIds = useMemo(() => {
    const folderIds = new Set(folders.filter(f => isLater(f.name)).map(f => f.id));
    return new Set([
      ...resources.filter(r => folderIds.has(r.folderId)).map(r => r.id),
      ...collections.filter(c => isLater(c.name)).flatMap(c => c.resourceIds),
    ]);
  }, [folders, resources, collections]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [compact, setCompact] = useState(isCompactViewport);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveFolderId, setSaveFolderId] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ id: string; confirmDelete: boolean } | null>(null);
  const activeId = selection?.id ?? null;
  const setActiveId = useCallback((id: string | null) => {
    setSelection(id ? { id, confirmDelete: false } : null);
  }, []);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [center,setCenter] = useState(false);
  const [badge,setBadge] = useState(0);
  const [seasonUrl, setSeasonUrl] = useState('');
  const [trailTitle,setTrailTitle] = useState('');
  const notices = useRef<Notify>(null);
  const notify: Notify = (...args) => notices.current?.(...args);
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
  const [dialog, setDialog] = useState<{ mode: 'create'; kind: 'folder' } | {
    mode: 'color'; kind: 'folder'; id: string; name: string;
  } | {
    mode: 'rename' | 'delete';
    kind: 'folder' | 'collection';
    id: string;
    name: string;
  } | null>(null);
  const [dialogName, setDialogName] = useState('');
  const [dialogStyle, setDialogStyle] = useState<FolderStyle>();
  const saveFolderStyle = (id: string) => {
    const folderOverrides = { ...preferences.folderOverrides };
    if (dialogStyle) folderOverrides[id] = dialogStyle;
    else delete folderOverrides[id];
    updatePreferences({ folderOverrides });
  };
  const [dialogColor, setDialogColor] = useState(folderPalette[0]);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [settingsTabRequest, setSettingsTabRequest] = useState<{ tab: SettingsTab }>();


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
  } = useWindows({ folders, collections, showWidgets });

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

  const openSave = useCallback((folderId?: string) => {
    setTrailTitle('');
    setSeasonUrl('');
    setSaveFolderId(folderId ?? null);
    setSaveOpen(true);
  }, []);

  const openCreateFolder = useCallback(() => {
    setDialogStyle(undefined);
    setDialog({ mode: 'create', kind: 'folder' });
    setDialogName('');
    setDialogError('');
    setDialogColor(folderPalette[folders.length % folderPalette.length]);
  }, [folders.length]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (deletionPending || welcomePending) {
        if (deletionPending && event.key === 'Escape') event.preventDefault();
        return;
      }
      if (dialog) {
        if (event.key === 'Escape' && !dialogBusy) setDialog(null);
        return;
      }
      if (activeId || saveOpen || tool || center || desktopMenu || folderMenu || collectionMenu) return;
      if (!spotlightOpen && !event.repeat && !event.defaultPrevented && !event.isComposing &&
        !(event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) {
        if (matchesWorkspaceShortcut(event, 'newSave')) {
          event.preventDefault();
          openSave();
          return;
        }
        if (focusedWindowId && matchesWorkspaceShortcut(event, 'closeWindow')) {
          event.preventDefault();
          close(focusedWindowId);
          return;
        }
      }
      if (matchesSpotlightShortcut(event)) {
        event.preventDefault();
        setSpotlightOpen((open) => !open);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === ',') {
        event.preventDefault();
        openSettings();
        return;
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeId, center, close, collectionMenu, deletionPending, desktopMenu, dialog, dialogBusy, focusedWindowId, folderMenu, openSave, openSettings, saveOpen, spotlightOpen, tool, welcomePending]);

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
          notify(added.length === 1 ? 'New save' : `${added.length} new saves`, added[0].title, 'success', added[0].id);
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
    const folder = folders.find((item) => item.id === draft.folderId);
    const created = await createResource({
      url: draft.url,
      title: draft.title,
      kind: draft.kind,
      folderId: draft.folderId,
      tags: draft.tags,
      note: draft.note,
    });

    setResources((current) => [created, ...current.filter(r => r.id !== created.id)]);
    if (draft.note) setNotesRevision(v => v + 1);
    if (folder) navigateFinder({ type: 'folder', id: folder.id });
    else navigateFinder({ type: 'smart', id: 'all' });
    notify(`Saved to ${folder?.name ?? 'your archive'}`, created.title, 'success', created.id);
    if (draft.tags.length) void fetchTags().then(setTags).catch(() => {});
  };

  const handleRefreshMetadata = async (id: string) => {
    try {
      const updated = await refreshResourceMetadata(id);
      setResources((current) =>
        current.map((resource) => (resource.id === id ? updated : resource)),
      );
      if (updated.note) setNotesRevision(value => value + 1);
    } catch (error) {
      notify('Could not refresh metadata', apiErrorMessage(error), 'error');
      throw error;
    }
  };

  const addFolder = async (name: string, color = folderPalette[folders.length % folderPalette.length]) => {
    const folder = await createFolderRequest({
      name,
      color,
    });
    setFolders((current) => [...current.filter(item => item.id !== folder.id), folder]);
    return folder;
  };

  const handleCreateFolder = async (name: string) => {
    try {
      const folder = await addFolder(name);
      navigateFinder({ type: 'folder', id: folder.id });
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
  };

  const openFolderDialog = (mode: 'rename' | 'delete', folder: WorkspaceFolder) => {
    setDialogError('');
    setDialog({ mode, kind: 'folder', id: folder.id, name: folder.name });
    setDialogName(folder.name);
  };

  const openFolderColor = (folder: WorkspaceFolder) => {
    setDialogError('');
    setDialogStyle(preferences.folderOverrides[folder.id]);
    setDialogColor(isHexColor(folder.color) ? folder.color : folderPalette[0]);
    setDialog({ mode: 'color', kind: 'folder', id: folder.id, name: folder.name });
  };

  const openCollectionDialog = (mode: 'rename' | 'delete', collection: WorkspaceCollection) => {
    setDialogError('');
    setDialog({ mode, kind: 'collection', id: collection.id, name: collection.name });
    setDialogName(collection.name);
  };

  const submitDialog = async () => {
    const current = dialog;
    if (!current || dialogBusy) return;

    if (current.mode === 'create') {
      const name = dialogName.trim();
      if (!name) return;
      setDialogBusy(true);
      setDialogError('');
      try {
        const created = await addFolder(name, dialogColor);
        saveFolderStyle(created.id);
        setDialog(null);
      } catch (error) {
        setDialogError(apiErrorMessage(error));
      } finally {
        setDialogBusy(false);
      }
      return;
    }

    if (current.mode === 'color') {
      setDialogBusy(true);
      setDialogError('');
      try {
        const updated = await updateFolderRequest(current.id, { color: dialogColor });
        saveFolderStyle(current.id);
        setFolders(items => items.map(item => item.id === updated.id ? updated : item));
        setDialog(null);
      } catch (error) {
        setDialogError(apiErrorMessage(error));
      } finally {
        setDialogBusy(false);
      }
      return;
    }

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
        } else {
          const updated = await updateCollectionRequest(current.id, { name });
          setCollections((items) =>
            items.map((item) => (item.id === updated.id ? updated : item)),
          );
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
      } else {
        await deleteCollectionRequest(current.id);
        setCollections((items) => items.filter((item) => item.id !== current.id));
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
      icon: FolderPlus,
      onSelect: openCreateFolder,
    },
    {
      id: 'sync',
      label: 'Sync archive',
      icon: RefreshCw,
      onSelect: () => refresh(),
    },
    { type: 'divider' },
    {
      id: 'wallpaper',
      label: 'Wallpaper & accent…',
      icon: ImageIcon,
      onSelect: () => {
        setSettingsTabRequest({ tab: 'appearance' });
        openSettings();
      },
    },
  ];

  const summarizeFolder = (folder: WorkspaceFolder) =>
    setTool({ type: 'friday', target: { type: 'folder', id: folder.id, title: folder.name } });

  const folderMenuItems: ContextMenuEntry[] = folderMenu
    ? [
        {
          id: 'open-folder',
          label: 'Open folder',
          icon: FolderIcon, folderId: folderMenu.folder.id, iconColor: folderMenu.folder.color,
          onSelect: () => newFinderWindow({ type: 'folder', id: folderMenu.folder.id }),
        },
        {
          id: 'friday-folder', label: 'Open with FRIDAY', icon: Sparkles, app: 'friday',
          onSelect: () => summarizeFolder(folderMenu.folder),
        },
        { type: 'divider' },
        {
          id: 'rename-folder',
          label: 'Rename…',
          icon: Pencil,
          onSelect: () => openFolderDialog('rename', folderMenu.folder),
        },
        {
          id: 'folder-color',
          label: 'Customize folder…',
          icon: Palette,
          onSelect: () => openFolderColor(folderMenu.folder),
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
          icon: Layers, iconColor: collectionMenu.collection.color,
          onSelect: () =>
            newFinderWindow({ type: 'collection', id: collectionMenu.collection.id }),
        },
        {
          id: 'friday-collection', label: 'Open with FRIDAY', icon: Sparkles, app: 'friday',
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
  };

  const closeActiveWindow = () => {
    if (focusedWindowId) close(focusedWindowId);
  };

  const openAccount = () => {
    setSettingsTabRequest({ tab: 'account' });
    openSettings();
  };

  return (
    <FolderStyles.Provider value={preferences}>
    <Tools.Provider value={setTool}>
    <ItemMenus resources={resources} notes={notebook.notes} openSave={setActiveId}
      requestDelete={id => setSelection({ id, confirmDelete: true })}
      openNote={openFinderNote} favorite={handleToggleFavorite}>
    <OverviewStage windows={windows} active={focusedWindowId} restore={restore}
      blocked={!!(activeId || saveOpen || spotlightOpen || dialog || tool || center ||
        desktopMenu || folderMenu || collectionMenu || deletionPending || welcomePending)}>
      <DesktopWallpaper id={wallpaper} image={customWallpaper} showGrid={preferences.showGrid} wallpaperFit={preferences.wallpaperFit} />

      <MenuBar
        onOpenBin={() => openFinder({ type: 'smart', id: 'bin' })}
        badge={badge}
        center={center}
        toggleCenter={() => setCenter(v => !v)}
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
        onNewFolder={openCreateFolder}
        onSettings={() => openSettings()}
        onOpenAccount={openAccount}
        onToggleTheme={toggleTheme}
        onLogout={logout}
        onCloseActive={closeActiveWindow}
        onRefresh={refresh}
        onSpotlight={() => setSpotlightOpen(true)}
        onAbout={() => { setSettingsTabRequest({ tab: 'about' }); openSettings(); }}
      />

      {showWidgets && <DesktopWidgets update={updatePreferences} preferences={preferences} resources={resources}
        ready={loadState === 'ready'} now={now} openArchive={() => openFinder({ type: 'smart', id: 'all' })}
        edit={() => { setSettingsTabRequest({ tab: 'appearance' }); openSettings(); }} />}
      {!compact && (
        <DesktopIcons
          showWidgets={showWidgets}
          folders={folders}
          folderCounts={folderCounts}
          layoutCommand={layoutCommand}
          onOpenFinder={openNewFinder}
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
                  onRestore={refresh}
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
                  onFolderColor={openFolderColor}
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
                  theme={theme}
                  compact={compact}
                  tabRequest={settingsTabRequest}
                  accent={accent}
                  wallpaper={wallpaper}
                  customWallpaper={customWallpaper}
                  preferences={preferences}
                  onPreferencesChange={updatePreferences}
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
                  onDeleteAccount={requestAccountDeletion}
                  onCancelAccountDeletion={cancelAccountDeletion}
                  onThemeChange={setTheme}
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
        smallIcons={preferences.dockSize === 'compact'}
        magnify={preferences.magnifyDock}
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
              role="dialog"
              aria-modal="true"
              aria-labelledby="item-dialog-title"
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onSubmit={(event) => {
                event.preventDefault();
                void submitDialog();
              }}
              className="max-h-[90dvh] overflow-y-auto w-[min(360px,calc(100vw-32px))] rounded-2xl border border-app-border/15 bg-app-panel p-4 shadow-2xl">
              <div className="flex items-start gap-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    dialog.mode === 'delete'
                      ? 'bg-brand-berry-500/15 text-app-danger'
                      : 'bg-app-accent/15 text-app-accent'
                  }`}>
                  {dialog.mode === 'delete' ? (
                    <Trash2 className="h-4 w-4" />
                  ) : dialog.mode === 'create' || dialog.mode === 'color' ? (
                    <FolderGlyph variant={dialogStyle} color={dialogColor} size={24} />
                  ) : (
                    <Pencil className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 id="item-dialog-title" className="text-[13px] font-bold text-app-text">
                    {dialog.mode === 'color' ? 'Customize folder' : dialog.mode === 'create' ? 'New folder' : dialog.mode === 'delete'
                      ? dialog.kind === 'folder'
                        ? 'Delete this folder?'
                        : 'Delete this collection?'
                      : dialog.kind === 'folder'
                        ? 'Rename folder'
                        : 'Rename collection'}
                  </h3>
                  {dialog.mode === 'delete' && <p className="mt-0.5 text-[10.5px] leading-relaxed text-app-muted">
                    {dialog.kind === 'folder'
                      ? `“${dialog.name}” will move to the Recycle Bin. Saves inside it stay in your archive.`
                      : `“${dialog.name}” will move to the Recycle Bin. The saves themselves stay in your archive.`}
                  </p>}
                </div>
              </div>

              {(dialog.mode === 'rename' || dialog.mode === 'create') && (
                <input
                  autoFocus
                  value={dialogName}
                  onChange={(event) => setDialogName(event.target.value)}
                  maxLength={60}
                  aria-label="Name"
                  disabled={dialogBusy}
                  placeholder={dialog.mode === 'create' ? 'Folder name' : undefined}
                  className="mt-3 w-full rounded-lg border border-app-border/15 bg-app-card/70 px-2.5 py-2 text-[11.5px] font-medium text-app-text outline-none focus:border-app-accent/50"
                />
              )}
              {(dialog.mode === 'create' || dialog.mode === 'color') && (
                <fieldset disabled={dialogBusy} className="mt-3 space-y-2">
                  <legend className="text-xs font-semibold text-app-muted">{dialog.mode === 'color' ? dialog.name : 'Icon color'}</legend>
                  <div className="flex flex-wrap items-center gap-2">
                    {folderPalette.map(color => (
                      <button key={color} type="button" aria-label={`Use ${color}`} aria-pressed={dialogColor.toLowerCase() === color.toLowerCase()}
                        onClick={() => setDialogColor(color)} style={{ backgroundColor: color }}
                        className="h-6 w-6 rounded-full border border-app-border/20 aria-pressed:ring-2 aria-pressed:ring-app-accent aria-pressed:ring-offset-2 aria-pressed:ring-offset-app-panel" />
                    ))}
                    <label className="flex items-center gap-1.5 text-xs text-app-muted">
                      <input type="color" value={dialogColor} onChange={event => setDialogColor(event.target.value)} className="h-7 w-8 cursor-pointer rounded-md border border-app-border/15 bg-app-card p-0.5" />
                      Custom
                    </label>
                  </div>
                  <FolderPicker allowDefault value={dialogStyle} color={dialogColor} change={setDialogStyle} />
                </fieldset>
              )}
              {dialogError && <p role="alert" className="mt-2 text-xs text-app-danger">{dialogError}</p>}

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={dialogBusy}
                  onClick={() => setDialog(null)}
                  className="arcivo-secondary rounded-lg border border-app-control px-2.5 py-1.5 text-[11px] font-semibold text-app-text transition-colors hover:bg-app-hover/5">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    dialogBusy ||
                    ((dialog.mode === 'create' || dialog.mode === 'rename') && dialogName.trim().length === 0)
                  }
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-transform ${
                    dialog.mode === 'delete'
                      ? 'arcivo-danger'
                      : 'arcivo-primary'
                  }`}>
                  {dialogBusy
                    ? 'Working…'
                    : dialog.mode === 'delete'
                      ? 'Move to Bin'
                      : dialog.mode === 'create' ? 'Create folder' : dialog.mode === 'color' ? 'Save changes' : 'Save name'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deletionPending && (
          <AccountDeletionPrompt
            key="account-deletion-prompt"
            deadline={user?.deletionScheduledFor}
            onCancelDeletion={cancelAccountDeletion}
            onLogout={logout}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!deletionPending && welcomePending && (
          <WelcomeTour
            key="welcome-tour"
            name={user?.fullName}
            onDone={dismissWelcome}
          />
        )}
      </AnimatePresence>

      <ResourceDrawer
        confirmDelete={selection?.confirmDelete}
        library={resources}
        onRelated={setActiveId}
        onAttach={(title, url) => {
          setActiveId(null);
          openSave(activeResource?.folderId);
          setTrailTitle(title);
          setSeasonUrl(url ?? '');
        }}
        resource={activeResource}
        folder={activeFolder}
        folders={folders}
        onUpdate={async (id, changes) => {
          const updated = await updateResource(id, changes);
          setResources(list => list.map(r => r.id === id ? updated : r));
          if (changes.tags) void fetchTags().then(setTags).catch(() => {});
          setNotesRevision(v => v + 1);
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
        }}
        onClose={() => setActiveId(null)}
        onToggleFavorite={(id) => void handleToggleFavorite(id)}
        onRefreshMetadata={handleRefreshMetadata}
      />

      <SaveModal
        initialTitle={trailTitle}
        seasonUrl={seasonUrl}
        onExisting={id => {
          if (!resources.some(item => item.id === id)) setReloadKey(key => key + 1);
          setActiveId(id);
        }}
        open={saveOpen}
        folders={folders}
        availableTags={tags}
        onCreateFolder={addFolder}
        defaultFolderId={saveFolderId}
        onClose={() => setSaveOpen(false)}
        onSave={handleSave}
      />

      <Notifications key={user?.id} account={user?.id ?? ''} ref={notices} badge={setBadge}
        open={center} close={() => setCenter(false)} visit={setActiveId}
        resources={resources} notes={notebook.notes} now={now} laterIds={laterIds}
        ready={loadState === 'ready' && !notebook.loading && !notebook.loadError}
        viewedSave={selection?.confirmDelete ? null : activeId}
        viewedNote={activeWindow?.app === 'notes' ? notebook.selected?.id : undefined}
        openNote={openFinderNote} />

      {!preferences.widgets.archive && <div className="pointer-events-none absolute bottom-24 left-4 z-0 hidden items-center gap-1.5 rounded-md bg-app-panel px-2 py-1 text-[10px] font-semibold text-app-muted lg:flex">
        <Sparkles className="h-3 w-3" />
        <span>{resources.length} saves in Arcivo</span>
      </div>}

      {loadState === 'error' && (
        <div className="pointer-events-none absolute left-4 top-14 z-20 flex max-w-xs items-start gap-2 rounded-xl border border-brand-berry-500/25 bg-app-panel/90 px-2.5 py-2 text-[10.5px] text-app-muted shadow-lg backdrop-blur-xl">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-app-danger" />
          <span>
            <strong className="block font-semibold text-app-text">Archive sync paused</strong>
            {loadError || 'Could not reach the Arcivo API.'}
          </span>
        </div>
      )}

      {tool?.type === 'friday' && <Friday key={tool.target.type + tool.target.id} target={tool.target} flush={notebook.flush}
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
    </OverviewStage>
    </ItemMenus>
    </Tools.Provider>
    </FolderStyles.Provider>
  );
}
