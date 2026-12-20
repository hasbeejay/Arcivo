import { useState } from 'react';
import { kindMeta, type WorkspaceResource } from '../../data/workspace';

export function ResourceCover({ resource }: { resource: WorkspaceResource }) {
  const [failed, setFailed] = useState('');
  const { thumbnailUrl, kind } = resource;
  const art = thumbnailUrl && thumbnailUrl !== failed;
  const Icon = kindMeta[kind].icon;
  const sleeve = kind === 'music' || kind === 'book';

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {art && (
        <img
          src={thumbnailUrl}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(thumbnailUrl)}
          className={`absolute inset-0 h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-700 ${sleeve ? 'scale-125 opacity-60 blur-lg' : 'group-hover:scale-105'}`}
        />
      )}
      {(!art || sleeve) && (
        <div className="absolute inset-0">
          <svg viewBox="0 0 400 160" preserveAspectRatio="none" className="h-full w-full text-white/30">
            {Array.from({ length: 19 }, (_, i) => (
              <path
                key={i}
                d={`M-10 ${45 + i * 8} C140 ${220 - i * 3}, 210 ${-105 + i * 10}, 410 ${12 + i * 9}`}
                stroke="currentColor"
                strokeWidth=".8"
                fill="none"
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            {kind === 'music' && (
              <span className="absolute left-[48%] aspect-square h-[72%] rounded-full bg-[repeating-radial-gradient(#25232b_0px,#111018_2px,#37323b_3px)] shadow-lg motion-safe:transition-transform motion-safe:duration-700 group-hover:translate-x-2 group-hover:rotate-45">
                <span className="absolute inset-[34%] rounded-full border-[5px] border-white/20 bg-brand-coral-500" />
              </span>
            )}
            <div
              className={`relative flex items-center justify-center overflow-hidden border border-white/30 bg-black/20 text-white shadow-xl backdrop-blur-md motion-safe:transition-transform motion-safe:duration-500 group-hover:rotate-0 ${kind === 'music' ? 'h-[78%] aspect-square -translate-x-[22%] -rotate-6 rounded' : kind === 'book' ? 'h-[78%] aspect-[2/3] -rotate-6 rounded-sm' : 'aspect-square h-[52%] rotate-6 rounded-2xl'}`}>
              {art ? (
                <img
                  src={thumbnailUrl}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Icon className="h-1/2 w-1/2" strokeWidth={1.4} />
              )}
            </div>
          </div>
        </div>
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />
    </div>
  );
}
