import { createContext, useContext, useId } from 'react';
import { folderStyles, type FolderStyle } from '../hooks/useAppearance';

export const FolderStyles = createContext<{
  folderStyle: FolderStyle;
  folderOverrides: Record<string, FolderStyle>;
}>({
  folderStyle: 'Classic',
  folderOverrides: {},
});

export function FolderGlyph({
  color,
  folderId,
  variant,
  size = 16,
  className = '',
}: {
  color: string;
  folderId?: string;
  variant?: FolderStyle;
  size?: number;
  className?: string;
}) {
  const { folderStyle, folderOverrides } = useContext(FolderStyles);
  const style = variant ?? (folderId ? folderOverrides[folderId] : undefined) ?? folderStyle;
  const id = useId().replace(/:/g, '');
  const face = `url(#${id})`;
  const back = 'M5 49V16Q5 10 11 10H24Q27 10 29 13L33 17H53Q59 17 59 23V49Q59 55 53 55H11Q5 55 5 49Z';
  const front = 'M3 30Q2 25 8 25H56Q62 25 61 30L58 50Q57 55 52 55H12Q7 55 6 50Z';
  return (
    <svg
      aria-hidden="true"
      data-folder-style={style}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`shrink-0 ${className}`}
      style={{ color }}
      fill="currentColor"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={id} x2="0.15" y2="1">
          <stop stopColor="color-mix(in srgb, currentColor 55%, white)" />
          <stop offset=".65" stopColor="currentColor" />
          <stop offset="1" stopColor="color-mix(in srgb, currentColor 82%, #17223a)" />
        </linearGradient>
      </defs>
      {style === 'Outline' ? (
        <>
          <path d={back} fillOpacity=".12" stroke="currentColor" strokeWidth="4.5" />
          <path d="M6 26H58" stroke="currentColor" strokeWidth="4" />
        </>
      ) : style === 'Vault' ? (
        <>
          <rect x="8" y="19" width="48" height="37" rx="6" fill={face} />
          <rect x="8" y="20" width="48" height="8" fill="#12233b" opacity=".24" />
          <rect x="3" y="10" width="58" height="14" rx="4" fill={face} />
          <rect x="22" y="32" width="20" height="9" rx="3" fill="white" />
          <path d="M27 36.5H37" stroke="currentColor" strokeWidth="3" />
        </>
      ) : style === 'Satchel' ? (
        <>
          <rect
            x="22"
            y="9"
            width="20"
            height="15"
            rx="5"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
          />
          <rect x="4" y="17" width="56" height="39" rx="7" />
          <path
            d="M4 24Q4 17 11 17H53Q60 17 60 24V32Q32 45 4 32Z"
            fill={face}
            stroke="#15264344"
            strokeWidth="2"
          />
          <rect x="27" y="32" width="10" height="12" rx="3" fill="#ffe0a1" />
        </>
      ) : (
        <>
          <path d={back} />
          <path d={back} fill="#162439" opacity=".26" />
          {style === 'Tabs' ? (
            <>
              <rect x="10" y="13" width="18" height="19" rx="3" fill="#ffa078" />
              <rect x="28" y="13" width="15" height="19" rx="3" fill="#ffd679" />
              <rect x="43" y="13" width="12" height="19" rx="3" fill="#6de1cd" />
            </>
          ) : (
            <rect x="10" y="20" width="44" height="20" rx="3" fill="#fffaf2" />
          )}
          {style === 'Glass' && (
            <rect x="14" y="13" width="36" height="34" rx="4" fill="#eafeff" transform="rotate(-10 32 30)" />
          )}
          <path
            d={front}
            fill={face}
            fillOpacity={style === 'Glass' ? 0.65 : 1}
            stroke="#ffffff99"
            strokeWidth="1.3"
          />
          {style === 'Classic' && <rect x="37" y="32" width="15" height="5" rx="2" fill="#fffd" />}
          {style === 'Arcivo' && <path d="M25 25H39V46L32 41L25 46Z" fill="#fff" />}
          {style === 'Tabs' && <rect x="21" y="35" width="22" height="7" rx="2" fill="#fffe" />}
          {style === 'Glass' && <path d="M6 29H42L15 52H10Z" fill="#ffffff59" />}
        </>
      )}
    </svg>
  );
}

export function FolderPicker({
  value,
  color,
  change,
  allowDefault = false,
}: {
  value?: FolderStyle;
  color: string;
  change: (style?: FolderStyle) => void;
  allowDefault?: boolean;
}) {
  const styles = allowDefault ? [undefined, ...folderStyles] : folderStyles;
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {styles.map((style) => (
        <button
          key={style ?? 'Default'}
          type="button"
          aria-pressed={value === style}
          className="flex flex-col items-center rounded-xl border border-app-border/10 py-1.5 text-[11px] font-medium text-app-text hover:bg-app-hover/5 aria-pressed:border-app-accent aria-pressed:bg-app-accent/10"
          onClick={() => change(style)}
        >
          <FolderGlyph color={color} variant={style} size={38} />
          {style ?? 'Default'}
        </button>
      ))}
    </div>
  );
}
