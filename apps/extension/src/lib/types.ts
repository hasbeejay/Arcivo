import type { Category } from '../../../api/src/modules/scraper/catalog';

export interface ExtensionUser {
  id: string;
  email: string | null;
  username?: string | null;
  fullName: string;
  avatarUrl: string | null;
}

export interface StoredSession {
  token: string;
  user: ExtensionUser;
  /** Unix epoch milliseconds. */
  expiresAt: number;
}

export interface ExtensionSettings {
  apiBase: string;
  workspaceUrl: string;
  defaultFolderId: string | null;
  defaultTags: string[];
  showBadge: boolean;
  notifications: boolean;
  autoScreenshot: boolean;
}

export interface ExtensionFolder {
  id: string;
  name: string;
  color: string;
  description: string;
  count: number;
  createdAt?: string;
}

export interface ExtensionTag {
  id: string;
  name: string;
  color: string;
  count: number;
}

export interface ExtensionCollectionItem {
  id: string;
  title: string;
  url: string;
  resourceType: string;
  thumbnailUrl?: string | null;
  faviconUrl?: string | null;
  folderId?: string | null;
  isFavorite?: boolean;
  watchStatus?: string | null;
  position?: number;
}

export interface ExtensionCollection {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  rules?: Record<string, unknown> | null;
  count: number;
  items: ExtensionCollectionItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PageMetadata {
  kind?: Category;
  title?: string;
  description?: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
  siteName?: string;
  author?: string;
}

export interface ResourcePreview {
  duplicate?: { id: string; title: string; folder: string } | null;
  url: string;
  title: string;
  description: string;
  resourceType: string;
  kind: string;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  siteName: string | null;
  author: string | null;
  durationMinutes: number | null;
  readingMinutes: number;
  source: string;
}

export interface SaveResourceInput {
  kind?: Category | 'general';
  tabPreview?: string;
  url: string;
  title?: string;
  description?: string;
  folderId?: string;
  tags?: string[];
  note?: string;
  pageMetadata?: PageMetadata;
}

export interface LibraryResource {
  id: string;
  url: string;
  title: string;
  description: string;
  resourceType: string;
  trail?: string[] | null;
  watchStatus?: string | null;
  folderId: string | null;
  folder: { id: string; name: string; color: string; description?: string } | null;
  tags: string[];
  isFavorite: boolean;
  isArchived: boolean;
  hasSnapshot: boolean;
  thumbnailUrl?: string | null;
  faviconUrl?: string | null;
  siteName?: string | null;
  author?: string | null;
  durationMinutes?: number | null;
  readingMinutes: number;
  aiSummary: string[];
  note: { title: string; body: string; updatedAt: string } | null;
  createdAt: string;
  updatedAt: string;
}

/** The create/update endpoints return the same enriched resource shape. */
export type SavedResource = LibraryResource;

export interface QueryResourcesInput {
  q?: string;
  type?: string;
  folderId?: string;
  favorite?: boolean;
  tags?: string[];
  anyTags?: string[];
  sort?: 'newest' | 'oldest' | 'title' | 'relevance';
  limit?: number;
  offset?: number;
}

export interface UpdateResourceInput {
  title?: string;
  description?: string;
  kind?: Category | 'general';
  folderId?: string | null;
  isFavorite?: boolean;
  tags?: string[];
  note?: string;
}

export interface CreateCollectionInput {
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  resourceIds?: string[];
}

export interface CreateNoteInput {
  title?: string;
  contentMarkdown?: string;
  resourceId?: string;
}

export interface ExtensionNote {
  id: string;
  title: string;
  contentMarkdown: string;
  resourceId: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PendingSave {
  id: string;
  input: SaveResourceInput;
  createdAt: number;
  attempts: number;
  lastError?: string;
}

export interface SaveResultSummary {
  saved: number;
  duplicates: number;
  failed: number;
  queued: number;
  total: number;
  error?: string;
}

export interface RetryPendingResult {
  attempted: number;
  saved: number;
  duplicates: number;
  dropped: number;
  remaining: number;
  error?: string;
}
