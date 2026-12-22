import { useId } from 'react';

const colors = {
  finder: ['#89e3d1', '#207a83'],
  friday: ['#998aff', '#322483'],
  notes: ['#ffde87', '#ec842e'],
  settings: ['#c3d2dc', '#536377'],
  'new-save': ['#ff987e', '#cd204e'],
  spotlight: ['#8398ee', '#34345f'],
  liked: ['#fc9c9a', '#bd2853'],
  recent: ['#aecf99', '#37847c'],
};
export type IconName = keyof typeof colors;

// Shared 64-unit artwork keeps the silhouettes consistent from title bar to dock.
export function AppIcon({
  name,
  size = 48,
  className = '',
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const [light, dark] = colors[name];
  const paper = `url(#${id}paper)`;
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={id} x2=".3" y2="1">
          <stop stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={id + 'paper'} x2="0" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#ffeeda" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="16"
        fill={`url(#${id})`}
        stroke={dark}
        strokeWidth="1.5"
      />
      <rect x="2" y="2" width="60" height="60" rx="15" fill="none" stroke="#fff" strokeOpacity=".35" />
      <g strokeLinecap="round" strokeLinejoin="round">
        {name === 'finder' && (
          <>
            <path
              fill="#165a66"
              d="M9 48V19Q9 15 13 15H25L31 21H51Q55 21 55 25V48Q55 52 51 52H13Q9 52 9 48"
            />
            <rect
              x="15"
              y="20"
              width="33"
              height="24"
              rx="3"
              fill="#ffac88"
              transform="rotate(-9 32 32)"
            />
            <rect x="15" y="23" width="35" height="22" rx="3" fill={paper} transform="rotate(5 32 32)" />
            <path
              d="M7 33Q7 29 11 29H53Q57 29 57 33L54 48Q53 51 50 51H14Q11 51 10 48Z"
              fill="#aff5e7"
              stroke="#e5fff6"
            />
            <rect x="25" y="35" width="14" height="4" rx="2" fill="#338687" />
          </>
        )}
        {name === 'friday' && (
          <>
            <path fill="#371e91" opacity=".45" d="M19 50a12 12 0 0 1-2-24 16 16 0 0 1 31 2 11 11 0 0 1-2 22H28l-9 6z"/>
            <path fill="#effaff" d="M19 47a12 12 0 0 1-2-24 16 16 0 0 1 31 2 11 11 0 0 1-2 22H28l-9 6z"/>
            <path fill="#6947dd" d="M32 15Q34 29 47 31Q34 33 32 46Q30 33 17 31Q30 29 32 15"/>
            <path fill="#a1fff9" d="M48 6Q49 13 56 14Q49 15 48 22Q47 15 40 14Q47 13 48 6"/>
          </>
        )}
        {name === 'notes' && (
          <>
            <rect x="11" y="13" width="42" height="43" rx="6" fill="#a85b23" />
            <path d="M11 17Q11 12 16 12H48Q53 12 53 17V41L41 53H16Q11 53 11 48Z" fill={paper} />
            <path d="M41 53V45Q41 41 45 41H53" fill="#ffca72" />
            {[20, 32, 44].map((x) => (
              <path key={x} d={`M${x} 9v8`} stroke="#674a38" strokeWidth="4" />
            ))}
            <path d="M19 26H45M19 34H39M19 42H31" stroke="#d29d55" strokeWidth="3" />
            <path d="M42 12H49V32L45.5 28L42 32Z" fill="#ed535c" />
          </>
        )}
        {name === 'new-save' && (
          <>
            <path d="M15 50V16Q15 11 20 11H39Q44 11 44 16V50L29.5 40Z" fill={paper} />
            <circle cx="44" cy="42" r="13" fill="#942446" stroke="#ffb39d" strokeWidth="2" />
            <path d="M38 42H50M44 36V48" stroke="white" strokeWidth="4" />
          </>
        )}
        {name === 'settings' && (
          <>
            <circle cx="32" cy="33" r="24" fill="#364553" />
            {Array.from({ length: 10 }, (_, i) => (
              <rect
                key={i}
                x="29"
                y="10"
                width="6"
                height="9"
                rx="1.5"
                transform={`rotate(${i * 36} 32 32)`}
                fill="#fff6e9"
              />
            ))}
            <circle cx="32" cy="32" r="14" stroke={paper} strokeWidth="8" fill="#768a9c" />
            <circle cx="32" cy="32" r="6" fill="#334553" stroke="#bacddb" strokeWidth="2" />
          </>
        )}
        {name === 'spotlight' && (
          <>
            <path d="M40 40L52 52" stroke="#ffca94" strokeWidth="8" />
            <circle
              cx="28"
              cy="28"
              r="17"
              fill="#b4e9fa"
              fillOpacity=".35"
              stroke="white"
              strokeWidth="5"
            />
            <path d="M26 16Q27 24 36 26Q27 27 26 36Q25 27 16 26Q25 24 26 16" fill="white" />
          </>
        )}
        {name === 'liked' && (
          <path
            d="M32 52C23 45 10 36 10 25C10 12 25 9 32 20C39 9 54 12 54 25C54 36 41 45 32 52Z"
            fill={paper}
          />
        )}
        {name === 'recent' && (
          <>
            <circle cx="32" cy="32" r="22" fill={paper} stroke="#34736a" strokeWidth="2" />
            <path d="M32 17V32L43 38" stroke="#324c50" strokeWidth="4" fill="none" />
            <path d="M32 32L21 41" stroke="#ed535c" strokeWidth="2" />
            <circle cx="32" cy="32" r="3" fill="#ed535c" />
          </>
        )}
      </g>
    </svg>
  );
}
