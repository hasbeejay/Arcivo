import { api } from './api';
import type {
  ResourceKind,
  WatchStatus,
  SortMode,
  WorkspaceCollection,
  WorkspaceFolder,
  WorkspaceResource,
  WorkspaceTag,
} from '../data/workspace';

export type ApiResourceType = Uppercase<ResourceKind> | 'GENERAL';

interface ApiFolder {
  id: string;
  name: string;
  color: string;
  description: string | null;
  count: number;
  createdAt: string;
}

interface ApiNote {
  title: string;
  body: string;
  updatedAt: string;
}

interface ApiResource {
  id: string;
  url: string;
  title: string;
  description: string;
  resourceType: ApiResourceType;
  trail?: string[];
  watchStatus?: WatchStatus | null;
  folderId: string | null;
  folder: { id: string; name: string; color: string; description: string } | null;
  tags: string[];
  isFavorite: boolean;
  isArchived: boolean;
  hasSnapshot: boolean;
  readingMinutes: number;
  durationMinutes?: number | null;
  aiSummary: string[];
  note: ApiNote | null;
  thumbnailUrl?: string | null;
  faviconUrl?: string | null;
  siteName?: string | null;
  author?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ApiTag {
  id: string;
  name: string;
  color: string;
  count: number;
}

interface ApiCollection {
  rules?: WorkspaceCollection['rules'];
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  count: number;
  items: { id: string }[];
  createdAt: string;
  updatedAt: string;
}

function apiType(kind: ResourceKind) {
  return kind.toUpperCase() as Uppercase<ResourceKind>;
}

function toFolder(folder: ApiFolder): WorkspaceFolder {
  return {
    id: folder.id,
    name: folder.name,
    color: folder.color,
    description: folder.description ?? '',
  };
}

function toTag(tag: ApiTag): WorkspaceTag {
  return {
    id: tag.id,
    name: tag.name,
    color: tag.color,
    count: tag.count,
  };
}

function toCollection(collection: ApiCollection): WorkspaceCollection {
  const resourceIds = collection.items.map((item) => item.id);
  return {
    id: collection.id,
    rules: collection.rules,
    name: collection.name,
    description: collection.description ?? '',
    color: collection.color,
    count: collection.count ?? resourceIds.length,
    resourceIds,
  };
}

function toResource(resource: ApiResource): WorkspaceResource {
  return {
    id: resource.id,
    url: resource.url,
    title: resource.title,
    description: resource.description,
    kind: resource.resourceType === 'GENERAL' ? 'article' : resource.resourceType.toLowerCase() as ResourceKind,
    trail: resource.trail,
    watchStatus: resource.watchStatus,
    folderId: resource.folderId ?? '',
    tags: resource.tags,
    isFavorite: resource.isFavorite,
    createdAt: resource.createdAt,
    readingMinutes: resource.readingMinutes,
    durationMinutes: resource.durationMinutes ?? null,
    hasSnapshot: resource.hasSnapshot,
    aiSummary: resource.aiSummary,
    thumbnailUrl: resource.thumbnailUrl ?? null,
    faviconUrl: resource.faviconUrl ?? null,
    siteName: resource.siteName ?? null,
    author: resource.author ?? null,
    note: resource.note ?? undefined,
  };
}

export interface WorkspaceSnapshot {
  folders: WorkspaceFolder[];
  resources: WorkspaceResource[];
  tags: WorkspaceTag[];
  collections: WorkspaceCollection[];
}

async function archivePages() {
  const rows = new Map<string, ApiResource>();
  for (let offset = 0; ; offset += 200) {
    const { data } = await api.get<ApiResource[]>('/resources', { params: { offset, limit: 200 } });
    const previous = rows.size;
    for (const resource of data) rows.set(resource.id, resource);
    if (data.length < 200 || previous === rows.size) return { data: Array.from(rows.values()) };
  }
}

export async function fetchWorkspace(): Promise<WorkspaceSnapshot> {
  const [foldersResponse, resourcesResponse, tagsResponse, collectionsResponse] =
    await Promise.all([
      api.get<ApiFolder[]>('/folders'),
      archivePages(),
      api.get<ApiTag[]>('/tags'),
      api.get<ApiCollection[]>('/collections'),
    ]);

  return {
    folders: foldersResponse.data.map(toFolder),
    resources: resourcesResponse.data.map(toResource),
    tags: tagsResponse.data.map(toTag),
    collections: collectionsResponse.data.map(toCollection),
  };
}

export async function fetchTags(): Promise<WorkspaceTag[]> {
  const { data } = await api.get<ApiTag[]>('/tags');
  return data.map(toTag);
}

export interface ResourcePreview {
  duplicate?: { id: string; title: string; folder: string } | null;
  url: string;
  title: string;
  description: string;
  resourceType: ApiResourceType;
  kind: ResourceKind;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  siteName: string | null;
  author: string | null;
  durationMinutes: number | null;
  readingMinutes: number;
  source: string;
}

/** Fetch title, description, thumbnail and source details without saving. */
export async function previewResource(url: string, signal?: AbortSignal): Promise<ResourcePreview> {
  const { data } = await api.post<ResourcePreview>('/resources/preview', { url }, { signal });
  return data;
}

export interface ResourceQueryInput {
  q?: string;
  type?: ResourceKind;
  folderId?: string;
  favorite?: boolean;
  tags?: string[];
  anyTags?: string[];
  sort?: SortMode;
  limit?: number;
}

/** Server-side search, ranking and filtering backed by PostgreSQL indexes. */
export async function queryResources(input: ResourceQueryInput): Promise<WorkspaceResource[]> {
  const params: Record<string, string | number> = {};
  if (input.q?.trim()) params.q = input.q.trim();
  if (input.type) params.type = apiType(input.type);
  if (input.folderId) params.folderId = input.folderId;
  if (input.favorite !== undefined) params.favorite = String(input.favorite);
  if (input.tags?.length) params.tags = input.tags.join(',');
  if (input.anyTags?.length) params.anyTags = input.anyTags.join(',');
  if (input.sort) params.sort = input.sort;
  if (input.limit) params.limit = input.limit;

  const { data } = await api.get<ApiResource[]>('/resources', { params });
  return data.map(toResource);
}

export interface CreateResourceInput {
  url: string;
  folderId?: string | null;
  tags?: string[];
  note?: string;
  title?: string;
  description?: string;
  kind?: ResourceKind;
}

export async function createResource(input: CreateResourceInput): Promise<WorkspaceResource> {
  const { data } = await api.post<ApiResource>('/resources', {
    url: input.url,
    ...(input.title ? { title: input.title } : {}),
    ...(input.description ? { description: input.description } : {}),
    ...(input.kind ? { resourceType: apiType(input.kind) } : {}),
    ...(input.folderId ? { folderId: input.folderId } : {}),
    ...(input.tags && input.tags.length > 0 ? { tags: input.tags } : {}),
    ...(input.note ? { note: input.note } : {}),
  });

  return toResource(data);
}

export interface UpdateResourceInput {
  trail?: string[];
  watchStatus?: WatchStatus | null;
  isFavorite?: boolean;
  folderId?: string | null;
  tags?: string[];
  note?: string;
  title?: string;
  description?: string;
  kind?: ResourceKind;
}

export async function updateResource(
  id: string,
  input: UpdateResourceInput,
): Promise<WorkspaceResource> {
  const { data } = await api.patch<ApiResource>(`/resources/${id}`, {
    ...(input.isFavorite !== undefined ? { isFavorite: input.isFavorite } : {}),
    ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
    ...(input.tags !== undefined ? { tags: input.tags } : {}),
    ...(input.note !== undefined ? { note: input.note } : {}),
    ...(input.trail && { trail: input.trail }),
    ...(input.watchStatus !== undefined ? { watchStatus: input.watchStatus } : {}),
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.kind !== undefined ? { resourceType: apiType(input.kind) } : {}),
  });

  return toResource(data);
}

/** Re-fetch link metadata for an existing archive item. */
export async function refreshResourceMetadata(id: string): Promise<WorkspaceResource> {
  const { data } = await api.post<ApiResource>(`/resources/${id}/refresh-metadata`);
  return toResource(data);
}

export interface CreateFolderInput {
  name: string;
  description?: string;
  color?: string;
}

export async function createFolder(input: CreateFolderInput): Promise<WorkspaceFolder> {
  const { data } = await api.post<ApiFolder>('/folders', {
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    ...(input.color ? { color: input.color } : {}),
  });

  return toFolder(data);
}

export interface UpdateFolderInput {
  name?: string;
  description?: string;
  color?: string;
}

export async function updateFolder(id: string, input: UpdateFolderInput): Promise<WorkspaceFolder> {
  const { data } = await api.patch<ApiFolder>(`/folders/${id}`, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.color !== undefined ? { color: input.color } : {}),
  });

  return toFolder(data);
}

export async function deleteFolder(id: string): Promise<void> {
  await api.delete(`/folders/${id}`);
}

export interface CreateTagInput {
  name: string;
  color?: string;
}

export async function createTag(input: CreateTagInput): Promise<WorkspaceTag> {
  const { data } = await api.post<ApiTag>('/tags', input);
  return toTag(data);
}

export interface UpdateTagInput {
  name?: string;
  color?: string;
}

export async function updateTag(id: string, input: UpdateTagInput): Promise<WorkspaceTag> {
  const { data } = await api.patch<ApiTag>(`/tags/${id}`, input);
  return toTag(data);
}

export async function deleteTag(id: string): Promise<void> {
  await api.delete(`/tags/${id}`);
}

export interface CreateCollectionInput {
  rules?: WorkspaceCollection['rules'];
  name: string;
  description?: string;
  color?: string;
  resourceIds?: string[];
}

export async function createCollection(input: CreateCollectionInput): Promise<WorkspaceCollection> {
  const { data } = await api.post<ApiCollection>('/collections', {
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    ...(input.color ? { color: input.color } : {}),
    ...(input.rules ? { rules: input.rules } : {}),
    ...(input.resourceIds?.length ? { resourceIds: input.resourceIds } : {}),
  });
  return toCollection(data);
}

export interface UpdateCollectionInput {
  rules?: WorkspaceCollection['rules'];
  name?: string;
  description?: string;
  color?: string;
}

export async function updateCollection(
  id: string,
  input: UpdateCollectionInput,
): Promise<WorkspaceCollection> {
  const { data } = await api.patch<ApiCollection>(`/collections/${id}`, input);
  return toCollection(data);
}

export async function deleteCollection(id: string): Promise<void> {
  await api.delete(`/collections/${id}`);
}

export async function addCollectionItem(
  collectionId: string,
  resourceId: string,
): Promise<WorkspaceCollection> {
  const { data } = await api.post<ApiCollection>(`/collections/${collectionId}/items`, {
    resourceId,
  });
  return toCollection(data);
}

export async function removeCollectionItem(
  collectionId: string,
  resourceId: string,
): Promise<WorkspaceCollection> {
  const { data } = await api.delete<ApiCollection>(
    `/collections/${collectionId}/items/${resourceId}`,
  );
  return toCollection(data);
}

export async function addFavorite(resourceId: string): Promise<WorkspaceResource> {
  const { data } = await api.post<ApiResource>(`/favorites/${resourceId}`);
  return toResource(data);
}

export async function removeFavorite(resourceId: string): Promise<WorkspaceResource> {
  const { data } = await api.delete<ApiResource>(`/favorites/${resourceId}`);
  return toResource(data);
}

export async function deleteResource(id: string) {
  await api.delete(`/resources/${id}`);
}
