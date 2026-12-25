import { Bookmark } from 'lucide-react';
import { useId } from 'react';

const palettes = {
  finder: ['#d13348', '#ff847c'],
  watchlist: ['#914cff', '#3044ed'],
  friday: ['#343264', '#090b22'],
  notes: ['#fff', '#f4f3ef'],
  settings: ['#e6e9ee', '#929da9'],
  'new-save': ['#63ed99', '#06af52'],
  spotlight: ['#67d8ff', '#1458ee'],
  liked: ['#42e791', '#009d57'],
  recent: ['#343640', '#09090b'],
};

export type IconName = keyof typeof palettes;

// Continuous corners keep the silhouette consistent from the menu bar to the dock.
const tile = 'M32 1C46 1 53 1 58 6S63 18 63 32 63 53 58 58 46 63 32 63 11 63 6 58 1 46 1 32 1 11 6 6 18 1 32 1Z';

export function AppIcon({ name, size = 48, className = '' }: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const [top, bottom] = palettes[name];
  const paint = (key: string) => `url(#${id}-${key})`;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true"
      className={`shrink-0 ${className}`} strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={id + '-base'} x2={name === 'finder' ? 1 : 0} y1={name === 'finder' ? 1 : 0} y2={name === 'finder' ? 0 : 1}>
          <stop stopColor={top} />
          {name === 'finder' && <stop offset=".5" stopColor="#e84a5f" />}
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
        <linearGradient id={id + '-edge'} x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".65" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".15" />
          <stop offset="1" stopOpacity=".12" />
        </linearGradient>
        <clipPath id={id + '-clip'}><path d={tile} /></clipPath>
      </defs>
      <g clipPath={paint('clip')}>
        <path d={tile} fill={paint('base')} />
        {name === 'finder' && (
          <Bookmark x={12} y={12} size={40} color="white" strokeWidth={2.3} />
        )}
        {name === 'watchlist' && (
          <>
            <path d="M0 0H64V21L0 43Z" fill="#e98aff" opacity=".32" />
            <rect x="9" y="15" width="46" height="32" rx="8" fill="#21106d" fillOpacity=".45" stroke="white" strokeWidth="3.5" />
            <path fill="white" d="M27 23Q25 22 25 25V37Q25 40 27 39L40 32Q42 31 40 30Z" />
            <path d="M24 54H40" stroke="#c9edff" strokeWidth="3.5" />
          </>
        )}
        {name === 'notes' && (
          <>
            <linearGradient id={id + '-gold'} x2="0" y2="1">
              <stop stopColor="#ffe578" />
              <stop offset="1" stopColor="#ffb600" />
            </linearGradient>
            <path fill={paint('gold')} d="M0 0H64V19H0Z" />
            <path stroke="#d6d5d2" strokeWidth="1.4" d="M0 31H64M0 42H64M0 53H64" />
            <path stroke="#bb913a" strokeDasharray="2 3" d="M0 23H64" />
          </>
        )}
        {name === 'friday' && (
          <>
            <radialGradient id={id + '-orb'} cx=".32" cy=".24" r=".8">
              <stop stopColor="#78ffff" />
              <stop offset=".36" stopColor="#0579ff" />
              <stop offset=".72" stopColor="#853eff" />
              <stop offset="1" stopColor="#ff639f" />
            </radialGradient>
            <circle cx="32" cy="32" r="25" fill={paint('orb')} />
            <path fill="#fff" fillOpacity=".32" d="M7 32Q20 8 34 32T57 32Q45 47 30 32T7 32" />
            <path stroke="white" strokeWidth="3.5" d="M17 30v4m7-10v16m8-22v28m8-20v12m7-8v4" />
          </>
        )}
        {name === 'settings' && (
          <g transform="translate(32 32)">
            <circle r="26" fill="#343943" stroke="#f7f9fc" strokeWidth="1.5" />
            <circle r="22" fill="none" stroke="#9098a3" strokeWidth="5" strokeDasharray="2 3.76" />
            <g fill="none" stroke="#e2e6ec">
              <circle r="13" strokeWidth="5" />
              {Array.from({ length: 12 }, (_, i) => (
                <path key={i} transform={`rotate(${i * 30})`} d="M0-14v-4" strokeWidth="4" />
              ))}
              <circle r="6" strokeWidth="2.5" />
            </g>
          </g>
        )}
        {name === 'new-save' && (
          <path d="M32 15V49M15 32H49" stroke="white" strokeWidth="7" />
        )}
        {name === 'spotlight' && (
          <g stroke="white" fill="none">
            <circle cx="28" cy="28" r="15" strokeWidth="5" />
            <path d="M39 39L51 51" strokeWidth="7" />
          </g>
        )}
        {name === 'liked' && (
          <path fill="white" d="M32 51C27 47 10 36 10 25C10 13 24 9 32 19C40 9 54 13 54 25C54 36 37 47 32 51Z" />
        )}
        {name === 'recent' && (
          <>
            <circle cx="32" cy="32" r="26" fill="white" />
            <circle cx="32" cy="32" r="22" stroke="#555864" strokeWidth="3" strokeDasharray="1 10.52" fill="none" />
            <path d="M22 25L32 32L44 20" fill="none" stroke="#171820" strokeWidth="4" />
            <path stroke="#ff7022" strokeWidth="2" d="M30 28L40 49" />
            <circle cx="32" cy="32" r="2.5" fill="#ff7022" />
          </>
        )}
        <path d={tile} fill="none" stroke={paint('edge')} strokeWidth="2" />
      </g>
    </svg>
  );
}

export { FolderGlyph } from './FolderIcons';
