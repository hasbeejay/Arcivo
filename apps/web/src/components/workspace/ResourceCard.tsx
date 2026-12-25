import { SymbolIcon } from '../../desktop/SymbolIcon';
import { watchLabels } from '../../data/workspace';
import { ItemMenuButton } from '../../desktop/ItemMenu';
import { FridayButton } from '../../desktop/Friday';
import { ResourceCover } from './ResourceCover';
import { memo, type KeyboardEvent } from 'react';
import { ArrowUpRight, Folder, ShieldCheck, Heart, StickyNote, X } from 'lucide-react';
import {
  kindMeta,
  resourceTimeLabel,
  safeHostname,
  type WorkspaceFolder,
  type WorkspaceResource,
} from '../../data/workspace';

interface ResourceCardProps {
  resource: WorkspaceResource;
  folder?: WorkspaceFolder;
  onToggleFavorite: (id: string) => void;
  onOpen: (id: string) => void;
  onRemove?: (id: string) => void;
  variant?: 'grid' | 'list';
  age: string;
}

function cardKeyActivate(event: KeyboardEvent<HTMLElement>, action: () => void) {
  if (event.target !== event.currentTarget) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    action();
  }
}

function FavoriteButton({
  resource,
  onToggleFavorite,
  className = '',
  tone = 'overlay',
}: {
  resource: WorkspaceResource;
  onToggleFavorite: (id: string) => void;
  className?: string;
  /** "overlay" sits on gradient art; "plain" sits on a card surface. */
  tone?: 'overlay' | 'plain';
}) {
  const surface =
    tone === 'plain'
      ? resource.isFavorite
        ? 'text-brand-caramel-600 hover:bg-brand-caramel-400/15 dark:text-brand-cream-300'
        : 'text-app-subtle hover:bg-app-hover/10 hover:text-brand-caramel-500'
      : resource.isFavorite
        ? 'bg-black/70 text-brand-cream-100'
        : 'bg-black/70 text-white hover:bg-black/80 hover:text-brand-cream-200';

  const star =
    tone === 'plain'
      ? resource.isFavorite
        ? 'fill-[#008a4b] text-[#008a4b] dark:fill-[#42e791] dark:text-[#42e791]'
        : ''
      : resource.isFavorite
        ? 'fill-[#42e791] text-[#42e791]'
        : '';

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onToggleFavorite(resource.id);
      }}
      aria-label={resource.isFavorite ? `Remove ${resource.title} from favorites` : `Add ${resource.title} to favorites`}
      aria-pressed={resource.isFavorite}
      className={`rounded-lg p-1.5 transition-colors ${tone === 'overlay' ? 'bg-black/30' : ''} ${surface} ${className}`}>
      <span className="favorite-star block">
        <Heart className={`h-3.5 w-3.5 ${star}`} />
      </span>
    </button>
  );
}

export const ResourceCard = memo(function ResourceCard(
  { resource, folder, onToggleFavorite, onOpen, onRemove, variant = 'grid', age }: ResourceCardProps,
) {
  const meta = kindMeta[resource.kind];
  const host = safeHostname(resource.url);
  const open = () => onOpen(resource.id);

  if (variant === 'list') {
    return (
      <article
        data-arcivo-save={resource.id}
        role="button"
        tabIndex={0}
        onClick={open}
        onKeyDown={(event) => cardKeyActivate(event, open)}
        className="finder-card finder-list group flex cursor-pointer items-center gap-3 rounded-2xl border border-app-border/10 bg-app-card/85 p-3 sm:gap-4 sm:p-4">
        <span
          className={`relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-tr text-white shadow-md sm:h-14 sm:w-14 ${meta.gradient}`}>
          <ResourceCover resource={resource} small />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h4 className="truncate text-[13px] font-semibold text-app-text transition-colors group-hover:text-app-accent sm:text-sm">
              {resource.title}
            </h4>
            {resource.watchStatus && <span className="text-[10px] text-app-accent">{watchLabels[resource.watchStatus]}</span>}
            <SymbolIcon accent icon={meta.icon} size={15} />
            {resource.note && <SymbolIcon icon={StickyNote} size={15} />}
          </div>
          <p className="mt-0.5 line-clamp-1 text-[11px] text-app-muted">{resource.description}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-app-subtle">
            <span className="flex items-center gap-1 font-mono">
              {resource.faviconUrl && (
                <img
                  loading="lazy" decoding="async" src={resource.faviconUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                  className="h-2.5 w-2.5 rounded-sm"
                />
              )}
              <span className="truncate">{resource.siteName || host}</span>
            </span>
            {resource.author && (
              <span className="max-w-[120px] truncate">· {resource.author}</span>
            )}
            {folder && (
              <span className="flex items-center gap-1">
                <SymbolIcon accent icon={Folder} folderId={folder.id} color={folder.color} size={15} />
                {folder.name}
              </span>
            )}
            <span>{age}</span>
            <span className="hidden sm:inline">
              {resourceTimeLabel(resource.kind, resource.readingMinutes, resource.durationMinutes)}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <div className="hidden items-center gap-1 md:flex">
            {resource.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="max-w-full truncate rounded-full bg-app-accent/10 px-2 py-0.5 text-[9px] font-medium text-app-accent">
                {tag}
              </span>
            ))}
          </div>
          <FridayButton small target={{ type: 'save', id: resource.id, title: resource.title }}/>
          <FavoriteButton resource={resource} onToggleFavorite={onToggleFavorite} tone="plain" />
          <ItemMenuButton title={resource.title} />
          {onRemove && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onRemove(resource.id);
              }}
              aria-label={`Remove ${resource.title} from collection`}
              className="rounded-lg p-1.5 text-app-subtle transition-colors hover:bg-brand-berry-500/10 hover:text-app-danger">
              <X className="h-4 w-4" />
            </button>
          )}
          <a
            href={resource.url}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
            aria-label={`Open ${resource.title} in a new tab`}
            className="rounded-lg p-1.5 text-app-subtle transition-colors hover:bg-app-hover/10 hover:text-app-accent">
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      </article>
    );
  }

  return (
    <article
      data-arcivo-save={resource.id}
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => cardKeyActivate(event, open)}
      className="finder-card finder-grid group flex h-full min-w-0 cursor-pointer flex-col rounded-2xl border border-app-border/10 bg-app-card/85">
      <div className={`card-preview relative aspect-video min-h-36 shrink-0 overflow-hidden rounded-t-[15px] bg-gradient-to-tr p-3.5 ${meta.gradient}`}>
        <ResourceCover resource={resource} />
        <div className="relative flex items-start justify-between">
          <span className="inline-flex items-center gap-1 card-kind min-w-0 truncate rounded-md border border-white/20 bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white">
            <SymbolIcon accent icon={meta.icon} size={14} />{meta.label}
          </span>
          <span className="flex items-center gap-1">
            {onRemove && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onRemove(resource.id);
                }}
                aria-label={`Remove ${resource.title} from collection`}
                className="rounded-lg bg-black/70 p-1.5 text-white transition-colors hover:bg-black/80 hover:text-brand-cream-100">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <FridayButton small target={{ type: 'save', id: resource.id, title: resource.title }}/>
            <FavoriteButton resource={resource} onToggleFavorite={onToggleFavorite} />
            <ItemMenuButton title={resource.title} />
          </span>
        </div>

        <div className="absolute inset-x-3.5 bottom-3 flex items-center justify-between">
          <span className="flex min-w-0 items-center gap-1 rounded-md border border-white/15 bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-white">
            {resource.faviconUrl && (
              <img
                loading="lazy" decoding="async" src={resource.faviconUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={(event) => {
                  event.currentTarget.style.display = 'none';
                }}
                className="h-2.5 w-2.5 rounded-sm"
              />
            )}
            <span className="truncate">{resource.siteName || host}</span>
          </span>
          {resource.watchStatus && <span className="shrink-0 rounded-md bg-black/60 px-2 py-1 text-[10px] font-semibold text-white">{watchLabels[resource.watchStatus]}</span>}
          {resource.hasSnapshot && (
            <span
              title="Reader copy saved"
              className="flex items-center gap-1 rounded-md border border-white/15 bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
              <ShieldCheck className="h-2.5 w-2.5" />
              Kept
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start gap-1.5">
          <h4 className="line-clamp-2 flex-1 break-words text-sm font-semibold text-app-text transition-colors group-hover:text-app-accent">
            {resource.title}
          </h4>
          {resource.note && (
            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-caramel-500" aria-label="Has a note" />
          )}
        </div>
        {resource.author && <p className="mt-1 truncate text-[11px] font-medium text-app-accent">{resource.author}</p>}
        <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-app-muted">{resource.description}</p>

        <div className="my-3 flex flex-wrap gap-1.5">
          {resource.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="max-w-full truncate rounded-full bg-app-accent/10 px-2 py-0.5 text-[9px] font-medium text-app-accent">
              {tag}
            </span>
          ))}
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-app-border/10 pt-3 text-[10px] text-app-subtle">
          <span className="flex min-w-0 items-center gap-1.5">
            {folder && (
              <>
                <SymbolIcon accent icon={Folder} folderId={folder.id} color={folder.color} size={15} />
                <span className="truncate">{folder.name}</span>
                <span className="text-app-subtle/60">·</span>
              </>
            )}
            <span className="shrink-0">{age}</span>
            <span className="shrink-0 text-app-subtle/60">·</span>
            <span className="truncate">
              {resourceTimeLabel(resource.kind, resource.readingMinutes, resource.durationMinutes)}
            </span>
          </span>
          <span className="card-details ml-1 flex shrink-0 items-center gap-1 font-semibold text-app-accent">
            Details <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </article>
  );
});
