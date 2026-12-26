import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Star,
  X,
} from 'lucide-react';
import {
  ApiError,
  queryResources,
  updateResource,
} from '../lib/api';
import {
  hostLabel,
  kindLabel,
  relativeTime,
} from '../lib/metadata';
import { isWatchable, categories } from '../../../api/src/modules/scraper/catalog';
import type {
  ExtensionCollection,
  ExtensionFolder,
  ExtensionTag,
  LibraryResource,
  QueryResourcesInput,
  StoredSession,
} from '../lib/types';
import { EmptyState, ErrorBanner, Spinner, cx } from '../ui';
import { ResourceDetail } from './ResourceDetail';
import { FileText, Library, Music2, PlayCircle, RotateCcw, Search } from 'lucide-react';

const PAGE_SIZE = 20;

type SortOption = NonNullable<QueryResourcesInput['sort']>;

interface LibraryTabProps {
  session: StoredSession;
  folders: ExtensionFolder[];
  tags: ExtensionTag[];
  collections: ExtensionCollection[];
  focusResourceId: string | null;
  initialQuery?: string;
  onFocusConsumed: () => void;
  onGoSave: () => void;
  onUnauthorized: () => void;
  onDataChanged: () => Promise<void> | void;
  onCollectionsChanged: () => Promise<void> | void;
}

function Thumb({
  resource,
  className = 'h-14 w-14',
}: {
  resource: Pick<LibraryResource, 'thumbnailUrl' | 'resourceType' | 'title'>;
  className?: string;
}) {
  const kind = (resource.resourceType || '').toLowerCase();
  const Icon = kind === 'music' || kind === 'podcast' ? Music2 : isWatchable(kind) ? PlayCircle : FileText;
  return (
    <span
      className={cx(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-brand-berry-900/70 to-brand-coral-500/20 text-brand-coral-200 ring-1 ring-inset ring-white/[0.06]',
        className,
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      {resource.thumbnailUrl && (
        <img
          src={resource.thumbnailUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  );
}

export function LibraryTab({
  session,
  folders,
  tags,
  collections,
  focusResourceId,
  initialQuery = '',
  onFocusConsumed,
  onGoSave,
  onUnauthorized,
  onDataChanged,
  onCollectionsChanged,
}: LibraryTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(focusResourceId);

  const [queryInput, setQueryInput] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery.trim());
  const [folderFilter, setFolderFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [sort, setSort] = useState<SortOption>('newest');

  const [items, setItems] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [favoriteBusy, setFavoriteBusy] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const requestSeq = useRef(0);

  useEffect(() => {
    if (focusResourceId) {
      setSelectedId(focusResourceId);
      onFocusConsumed();
    }
  }, [focusResourceId, onFocusConsumed]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(queryInput.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  const buildQuery = useCallback(
    (offset: number): QueryResourcesInput => ({
      ...(debouncedQuery ? { q: debouncedQuery } : {}),
      ...(folderFilter ? { folderId: folderFilter } : {}),
      ...(typeFilter ? { type: typeFilter } : {}),
      ...(favoriteOnly ? { favorite: true } : {}),
      sort,
      limit: PAGE_SIZE,
      offset,
    }),
    [debouncedQuery, folderFilter, typeFilter, favoriteOnly, sort],
  );

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const list = await queryResources(session.token, buildQuery(0));
        if (seq !== requestSeq.current) return;
        setItems(list);
        setHasMore(list.length === PAGE_SIZE);
      } catch (err) {
        if (seq !== requestSeq.current) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          onUnauthorized();
          return;
        }
        setItems([]);
        setHasMore(false);
        setError(err instanceof Error ? err.message : 'Could not load your library.');
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.token, buildQuery, reloadKey]);

  const loadMore = async () => {
    if (loadingMore || loading || !hasMore) return;
    const seq = requestSeq.current;
    setLoadingMore(true);
    setError(null);
    try {
      const list = await queryResources(session.token, buildQuery(items.length));
      if (seq !== requestSeq.current) return;
      setItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...list.filter((item) => !seen.has(item.id))];
      });
      setHasMore(list.length === PAGE_SIZE);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not load more saves.');
    } finally {
      setLoadingMore(false);
    }
  };

  const hasActiveFilters = Boolean(
    queryInput.trim() || folderFilter || typeFilter || favoriteOnly || sort !== 'newest',
  );

  const clearFilters = () => {
    setQueryInput('');
    setDebouncedQuery('');
    setFolderFilter('');
    setTypeFilter('');
    setFavoriteOnly(false);
    setSort('newest');
  };

  const handleCardFavorite = async (resource: LibraryResource) => {
    if (favoriteBusy) return;
    setFavoriteBusy(resource.id);
    setError(null);
    try {
      const updated = await updateResource(session.token, resource.id, {
        isFavorite: !resource.isFavorite,
      });
      setItems((current) =>
        current
          .map((item) => (item.id === updated.id ? updated : item))
          .filter((item) => !(favoriteOnly && !item.isFavorite)),
      );
      void onDataChanged();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not update favorite.');
    } finally {
      setFavoriteBusy(null);
    }
  };

  const applyResourceUpdate = (updated: LibraryResource) => {
    setItems((current) => {
      const exists = current.some((item) => item.id === updated.id);
      const stillMatches =
        (!favoriteOnly || updated.isFavorite) &&
        (!folderFilter || updated.folderId === folderFilter) &&
        (!typeFilter || updated.resourceType === typeFilter);
      if (!stillMatches) return current.filter((item) => item.id !== updated.id);
      return exists
        ? current.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...current];
    });
    void onDataChanged();
  };

  if (selectedId) {
    return (
      <ResourceDetail
        session={session}
        resourceId={selectedId}
        folders={folders}
        tags={tags}
        collections={collections}
        onBack={() => setSelectedId(null)}
        onUnauthorized={onUnauthorized}
        onResourceChanged={(updated) => applyResourceUpdate(updated)}
        onResourceDeleted={(id) => {
          setItems((current) => current.filter((item) => item.id !== id));
          setSelectedId(null);
          void onDataChanged();
        }}
        onCollectionsChanged={onCollectionsChanged}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Search & filters */}
      <div className="space-y-2 border-b border-white/[0.06] px-4 pb-3 pt-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-ink-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value)}
            placeholder="Search titles, tags, sites…"
            aria-label="Search your library"
            className="arcivo-input py-2 pl-8 pr-8"
          />
          {queryInput && (
            <button
              type="button"
              onClick={() => setQueryInput('')}
              aria-label="Clear search"
              className="absolute right-2 top-1.5 rounded-lg p-1 text-brand-ink-400 transition-colors hover:bg-white/[0.06] hover:text-brand-ink-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <select
            aria-label="Filter by folder"
            value={folderFilter}
            onChange={(event) => setFolderFilter(event.target.value)}
            className="arcivo-select px-2 py-1.5 text-[10.5px]"
          >
            <option value="">All folders</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            className="arcivo-select px-2 py-1.5 text-[10.5px]"
          >
            <option value="">All types</option>
            {Object.entries(categories).map(([key, label]) => (
              <option key={key} value={key.toUpperCase()}>
                {label}
              </option>
            ))}
            <option value="GENERAL">Link</option>
          </select>
          <select
            aria-label="Sort saves"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortOption)}
            className="arcivo-select px-2 py-1.5 text-[10.5px]"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title A–Z</option>
            <option value="relevance">Best match</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={favoriteOnly}
              onClick={() => setFavoriteOnly((current) => !current)}
              className={cx(
                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors',
                favoriteOnly
                  ? 'border-brand-coral-400/50 bg-brand-coral-400/15 text-brand-coral-200'
                  : 'border-white/10 bg-white/[0.03] text-brand-ink-300 hover:border-white/20 hover:text-brand-ink-100',
              )}
            >
              <Star
                className="h-2.5 w-2.5"
                fill={favoriteOnly ? 'currentColor' : 'none'}
                aria-hidden="true"
              />{' '}
              Favorites only
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[10px] font-medium text-brand-ink-400 underline-offset-2 transition-colors hover:text-brand-coral-300 hover:underline"
              >
                Clear all
              </button>
            )}
          </div>
          <span className="shrink-0 text-[9.5px] tabular-nums text-brand-ink-400">
            {loading ? 'Loading…' : `${items.length}${hasMore ? '+' : ''} save${items.length === 1 ? '' : 's'}`}
          </span>
        </div>
      </div>

      {/* Results */}
      <div className="arcivo-scroll min-h-0 flex-1 overflow-y-auto p-3">
        {error && (
          <div className="mb-2.5">
            <ErrorBanner
              action={
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="font-semibold underline underline-offset-2 hover:text-white"
                >
                  Retry
                </button>
              }
            >
              {error}
            </ErrorBanner>
          </div>
        )}

        {loading ? (
          <div className="space-y-2" aria-label="Loading library">
            {[0, 1, 2, 3].map((index) => (
              <div
                key={index}
                className="flex animate-pulse items-center gap-2.5 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-2.5"
              >
                <span className="h-14 w-14 shrink-0 rounded-xl bg-white/[0.05]" />
                <span className="flex-1 space-y-2">
                  <span className="block h-2.5 w-3/4 rounded-full bg-white/[0.06]" />
                  <span className="block h-2 w-1/2 rounded-full bg-white/[0.04]" />
                </span>
              </div>
            ))}
          </div>
        ) : items.length === 0 && !error ? (
          <div className="pt-2">
            {hasActiveFilters ? (
              <EmptyState
                icon={Search}
                title="No saves match those filters"
                body="Try a different search, folder or type — or clear the filters to browse everything."
                action={
                  <button type="button" onClick={clearFilters} className="arcivo-btn-secondary">
                    Clear filters
                  </button>
                }
              />
            ) : (
              <EmptyState
                icon={Library}
                title="Your library is waiting"
                body="Save a link from the Save tab and it will show up here with search, favorites and folders."
                action={
                  <button type="button" onClick={onGoSave} className="arcivo-btn-primary py-2">
                    Save a link
                  </button>
                }
              />
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((resource) => {
              const host = hostLabel(resource.url);
              const time = relativeTime(resource.createdAt);
              return (
                <div
                  key={resource.id}
                  className="group flex items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-2 pr-1.5 transition-colors hover:border-white/[0.14] hover:bg-white/[0.045]"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(resource.id)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 rounded-xl p-0.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-brand-coral-300"
                  >
                    <Thumb resource={resource} />
                    <span className="min-w-0 flex-1 py-0.5">
                      <span className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-brand-ink-50">
                        {resource.title}
                      </span>
                      <span className="mt-1 block truncate text-[9.5px] text-brand-ink-400">
                        {[resource.siteName || host, kindLabel(undefined, resource.resourceType), time]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {(resource.folder || resource.tags.length > 0) && (
                        <span className="mt-1 flex flex-wrap items-center gap-1">
                          {resource.folder && (
                            <span className="inline-flex max-w-[120px] items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-medium text-brand-ink-200">
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: resource.folder.color || '#96B49E' }}
                              />
                              <span className="truncate">{resource.folder.name}</span>
                            </span>
                          )}
                          {resource.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="max-w-[90px] truncate rounded-full border border-brand-sage-400/20 bg-brand-sage-400/[0.08] px-1.5 py-0.5 text-[9px] font-medium text-brand-sage-200"
                            >
                              #{tag}
                            </span>
                          ))}
                          {resource.tags.length > 2 && (
                            <span className="text-[9px] text-brand-ink-400">
                              +{resource.tags.length - 2}
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCardFavorite(resource)}
                    disabled={favoriteBusy === resource.id}
                    aria-label={
                      resource.isFavorite
                        ? `Remove ${resource.title} from favorites`
                        : `Add ${resource.title} to favorites`
                    }
                    aria-pressed={resource.isFavorite}
                    className={cx(
                      'arcivo-icon-btn mt-0.5',
                      resource.isFavorite && 'text-brand-coral-300 hover:text-brand-coral-200',
                    )}
                  >
                    {favoriteBusy === resource.id ? (
                      <Spinner className="h-3.5 w-3.5" />
                    ) : (
                      <Star
                        className="h-3.5 w-3.5"
                        fill={resource.isFavorite ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </div>
              );
            })}

            {hasMore && (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className="arcivo-btn-secondary mt-1 w-full"
              >
                {loadingMore ? (
                  <>
                    <Spinner className="h-3.5 w-3.5" /> Loading more…
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Load more saves
                  </>
                )}
              </button>
            )}
            {!hasMore && items.length > 0 && (
              <p className="pb-1 pt-2 text-center text-[9.5px] text-brand-ink-400">
                You&apos;re all caught up · {items.length} save{items.length === 1 ? '' : 's'}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
