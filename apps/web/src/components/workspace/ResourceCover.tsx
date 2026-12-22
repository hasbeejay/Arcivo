import { useEffect, useRef, useState } from 'react';
import { safeHostname, type WorkspaceResource } from '../../data/workspace';
import { api } from '../../lib/api';

// A grid, list and drawer can show the same save. Share repairs and limit
// concurrent scraping when opening a large archive with older entries.
const repairs = new Map<string, { expires: number; result: Promise<string | null> }>();
const waiting: Array<() => void> = [];
let running = 0;

function repair(id: string, previous: string | null) {
  const key = id + ':' + (previous ?? '');
  const hit = repairs.get(key);
  if (hit && hit.expires > Date.now()) return hit.result;
  const result = new Promise<string | null>((resolve) => {
    const run = async () => {
      running++;
      try {
        const { data } = await api.post<{ thumbnailUrl: string | null }>(
          `/resources/${id}/refresh-preview`,
        );
        resolve(data.thumbnailUrl);
      } catch {
        resolve(null);
      } finally {
        running--;
        waiting.shift()?.();
      }
    };
    if (running < 3) void run();
    else waiting.push(run);
  });
  if (repairs.size >= 300) repairs.delete(repairs.keys().next().value!);
  repairs.set(key, { result, expires: Date.now() + 300000 });
  return result;
}

type Props = { resource: WorkspaceResource; small?: boolean };

export function ResourceCover({ resource, small }: Props) {
  return <Cover key={resource.id + ':' + resource.thumbnailUrl} resource={resource} small={small} />;
}

function Cover({ resource, small }: Props) {
  const host = safeHostname(resource.url);
  const original = resource.thumbnailUrl ?? null;
  const [image, setImage] = useState(original);
  const [exhausted, setExhausted] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const failImage = () => {
    const retry = image === original && !original?.startsWith('data:');
    setWaiting(retry);
    setExhausted(!retry);
    setImage(null);
  };
  const [portrait, setPortrait] = useState(['book','movie','series','episode','streaming','game','music','podcast'].includes(resource.kind));
  const [waitingForImage, setWaiting] = useState(!image);
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (image || exhausted || !root.current) return;
    let cancelled = false;
    const load = async () => {
      const next = await repair(resource.id, original);
      if (cancelled) return;
      if (next && next !== original) setImage(next);
      setWaiting(false);
    };
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void load();
      }
    });
    observer.observe(root.current);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [image, exhausted, original, resource.id]);

  return (
    <span
      ref={root}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden bg-app-bg">
      {image ? (
        <>
          {portrait && !small && (
            <img
              src={image}
              loading="lazy" decoding="async"
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-xl"
            />
          )}
          <img
            src={image}
            alt=""
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onLoad={({ currentTarget: img }) => {
              if (img.naturalWidth < 8 || img.naturalHeight < 8) failImage();
              else setPortrait(img.naturalWidth / img.naturalHeight < 1.2);
            }}
            onError={failImage}
            className={`relative h-full w-full card-image ${portrait ? 'object-contain' : 'object-cover object-top'}`}
          />
        </>
      ) : (
        <span
          className={`flex max-w-full items-center gap-3 ${small ? '' : 'px-6'} ${waitingForImage ? 'motion-safe:animate-pulse' : ''}`}>
          {resource.faviconUrl && !iconFailed ? (
            <img
              src={resource.faviconUrl}
              loading="lazy" decoding="async"
              referrerPolicy="no-referrer"
              alt=""
              onError={() => setIconFailed(true)}
              className="h-6 w-6 shrink-0 rounded-md"
            />
          ) : (
            small && <span className="font-semibold uppercase text-app-muted">{host.slice(0, 2)}</span>
          )}
          {!small && (
            <span className="line-clamp-2 break-words text-[13px] font-semibold leading-5 text-app-text">
              {resource.author || resource.siteName || host}
            </span>
          )}
        </span>
      )}
      {!small && (
        <span className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25" />
      )}
    </span>
  );
}
