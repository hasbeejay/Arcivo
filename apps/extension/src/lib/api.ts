import { normalizeApiBase } from './config';
import { clearSession, loadSession, loadSettings, saveSession } from './storage';
import type {
  CreateCollectionInput,
  CreateNoteInput,
  ExtensionCollection,
  ExtensionFolder,
  ExtensionNote,
  ExtensionTag,
  ExtensionUser,
  LibraryResource,
  PageMetadata,
  QueryResourcesInput,
  ResourcePreview,
  SaveResourceInput,
  SavedResource,
  StoredSession,
  UpdateResourceInput,
} from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

interface LoginResponse {
  user: ExtensionUser;
  accessToken: string;
  refreshToken: string;
}

interface ExtensionTokenResponse {
  token: string;
  expiresIn: string;
  user: ExtensionUser;
}

async function resolveApiBase(): Promise<string> {
  const settings = await loadSettings();
  return normalizeApiBase(settings.apiBase);
}

export async function getApiBase(): Promise<string> {
  return resolveApiBase();
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  baseOverride?: string,
): Promise<T> {
  const base = baseOverride ? normalizeApiBase(baseOverride) : await resolveApiBase();
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(`Cannot reach Arcivo at ${base}. Check your connection and API URL.`, 0);
  }

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const body = data as { message?: string | string[] } | string | null;
    const rawMessage =
      typeof body === 'string' ? body : Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    const message = rawMessage || response.statusText || 'Something went wrong. Please try again.';
    throw new ApiError(message, response.status);
  }

  return data as T;
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

/** Parse JWT expiry without a decoding dependency. */
function expiryFromToken(token: string): number {
  try {
    const payload = token.split('.')[1];
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(normalized)) as { exp?: number };
    if (typeof json.exp === 'number') return json.exp * 1000;
  } catch {
    // fall through to a conservative default
  }
  return Date.now() + 30 * 24 * 60 * 60 * 1000;
}

export async function signIn(identifier: string, password: string): Promise<StoredSession> {
  const trimmed = identifier.trim();
  const account = await request<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      [trimmed.includes('@') ? 'email' : 'username']: trimmed,
      password,
    }),
  });

  const extension = await request<ExtensionTokenResponse>(
    '/auth/extension-token',
    {
      method: 'POST',
      headers: authHeaders(account.accessToken),
    },
  );

  const session: StoredSession = {
    token: extension.token,
    user: extension.user,
    expiresAt: expiryFromToken(extension.token),
  };

  await saveSession(session);
  return session;
}

export async function fetchCurrentUser(token: string): Promise<ExtensionUser> {
  return request<ExtensionUser>('/auth/me', { headers: authHeaders(token) });
}

export async function signOut(): Promise<void> {
  await clearSession();
}

/* -------------------------------------------------------------------------- */
/* Folders, tags & collections                                                */
/* -------------------------------------------------------------------------- */

export async function fetchFolders(token: string): Promise<ExtensionFolder[]> {
  return request<ExtensionFolder[]>('/folders', { headers: authHeaders(token) });
}

export async function createFolder(
  token: string,
  input: { name: string; color?: string; description?: string },
): Promise<ExtensionFolder> {
  return request<ExtensionFolder>('/folders', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({
      name: input.name.trim(),
      ...(input.color ? { color: input.color } : {}),
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    }),
  });
}

export async function fetchTags(token: string): Promise<ExtensionTag[]> {
  return request<ExtensionTag[]>('/tags', { headers: authHeaders(token) });
}

export async function fetchCollections(token: string): Promise<ExtensionCollection[]> {
  return request<ExtensionCollection[]>('/collections', { headers: authHeaders(token) });
}

export async function createCollection(
  token: string,
  input: CreateCollectionInput,
): Promise<ExtensionCollection> {
  return request<ExtensionCollection>('/collections', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({
      name: input.name.trim(),
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
      ...(input.color ? { color: input.color } : {}),
      ...(input.icon ? { icon: input.icon } : {}),
      ...(input.resourceIds?.length ? { resourceIds: input.resourceIds } : {}),
    }),
  });
}

export async function deleteCollection(token: string, id: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/collections/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function addCollectionItem(
  token: string,
  collectionId: string,
  resourceId: string,
): Promise<ExtensionCollection> {
  return request<ExtensionCollection>(`/collections/${encodeURIComponent(collectionId)}/items`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ resourceId }),
  });
}

export async function removeCollectionItem(
  token: string,
  collectionId: string,
  resourceId: string,
): Promise<ExtensionCollection> {
  return request<ExtensionCollection>(
    `/collections/${encodeURIComponent(collectionId)}/items/${encodeURIComponent(resourceId)}`,
    {
      method: 'DELETE',
      headers: authHeaders(token),
    },
  );
}

/* -------------------------------------------------------------------------- */
/* Resources                                                                  */
/* -------------------------------------------------------------------------- */

export async function previewResource(
  token: string,
  url: string,
  pageMetadata?: PageMetadata,
): Promise<ResourcePreview> {
  return request<ResourcePreview>('/resources/preview', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({
      url,
      ...(pageMetadata ? { pageMetadata } : {}),
    }),
  });
}

export async function saveResource(
  token: string,
  input: SaveResourceInput,
): Promise<SavedResource> {
  return request<SavedResource>('/resources', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({
      url: input.url,
      ...(input.kind ? { resourceType: input.kind.toUpperCase() } : {}),
      ...(input.tabPreview ? { tabPreview: input.tabPreview } : {}),
      ...(input.title?.trim() ? { title: input.title.trim() } : {}),
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
      ...(input.pageMetadata ? { pageMetadata: input.pageMetadata } : {}),
      ...(input.folderId ? { folderId: input.folderId } : {}),
      ...(input.tags && input.tags.length > 0 ? { tags: input.tags } : {}),
      ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    }),
  });
}

export async function queryResources(
  token: string,
  query: QueryResourcesInput = {},
): Promise<LibraryResource[]> {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.type) params.set('type', query.type.toUpperCase());
  if (query.folderId) params.set('folderId', query.folderId);
  if (query.favorite !== undefined) params.set('favorite', String(query.favorite));
  if (query.tags?.length) params.set('tags', query.tags.join(','));
  if (query.anyTags?.length) params.set('anyTags', query.anyTags.join(','));
  if (query.sort) params.set('sort', query.sort);
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.offset !== undefined) params.set('offset', String(query.offset));
  const suffix = params.toString();
  return request<LibraryResource[]>(`/resources${suffix ? `?${suffix}` : ''}`, {
    headers: authHeaders(token),
  });
}

export async function fetchResource(token: string, id: string): Promise<LibraryResource> {
  return request<LibraryResource>(`/resources/${encodeURIComponent(id)}`, {
    headers: authHeaders(token),
  });
}

export async function updateResource(
  token: string,
  id: string,
  input: UpdateResourceInput,
): Promise<LibraryResource> {
  return request<LibraryResource>(`/resources/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.kind ? { resourceType: input.kind.toUpperCase() } : {}),
      ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
      ...(input.isFavorite !== undefined ? { isFavorite: input.isFavorite } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    }),
  });
}

export async function deleteResource(token: string, id: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/resources/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function refreshResourceMetadata(
  token: string,
  id: string,
): Promise<LibraryResource> {
  return request<LibraryResource>(`/resources/${encodeURIComponent(id)}/refresh-metadata`, {
    method: 'POST',
    headers: authHeaders(token),
  });
}

/* -------------------------------------------------------------------------- */
/* Notes                                                                      */
/* -------------------------------------------------------------------------- */

export async function createNote(token: string, input: CreateNoteInput): Promise<ExtensionNote> {
  return request<ExtensionNote>('/notes', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({
      ...(input.title?.trim() ? { title: input.title.trim().slice(0, 160) } : {}),
      ...(input.contentMarkdown?.trim()
        ? { contentMarkdown: input.contentMarkdown.trim().slice(0, 20000) }
        : {}),
      ...(input.resourceId ? { resourceId: input.resourceId } : {}),
    }),
  });
}

/* -------------------------------------------------------------------------- */
/* Connection probe                                                           */
/* -------------------------------------------------------------------------- */

export async function probeApi(
  apiBase: string,
  token?: string,
): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
  const base = normalizeApiBase(apiBase);
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${base}/`, {
      headers: token ? authHeaders(token) : undefined,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - started;
    if (!response.ok) {
      return { ok: false, message: `API responded with HTTP ${response.status}.`, latencyMs };
    }
    return { ok: true, message: `Connected in ${latencyMs} ms.`, latencyMs };
  } catch {
    return {
      ok: false,
      message: `No response from ${base}. Check the URL and make sure the API is running.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Attempt to restore a saved session with a live user check. */
export async function restoreSession(): Promise<StoredSession | null> {
  const stored = await loadSession();
  if (!stored) return null;
  const user = await fetchCurrentUser(stored.token);
  const refreshed = { ...stored, user };
  await saveSession(refreshed);
  return refreshed;
}
