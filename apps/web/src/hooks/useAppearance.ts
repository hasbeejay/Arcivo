import { useCallback, useEffect, useState } from 'react';

export type AccentId = 'raspberry' | 'sage' | 'caramel' | 'coral' | 'teal' | 'ink';
export type AccentChoice = AccentId | `#${string}`;
export type WallpaperId = 'aurora' | 'sage' | 'sunset' | 'dusk' | 'rose' | 'paper' | 'custom';

export const widgetLabels = {
  clock: 'Clock', calendar: 'Calendar', weather: 'Weather', archive: 'Archive activity',
} as const;
export type WidgetName = keyof typeof widgetLabels;

export const folderStyles = ['Classic', 'Arcivo', 'Glass', 'Tabs', 'Outline', 'Vault', 'Satchel'] as const;
export type FolderStyle = typeof folderStyles[number];
export type WidgetLayout = Partial<Record<WidgetName, { x: number; y: number }>>;

export interface DesktopPreferences {
  widgetLayout: WidgetLayout;
  folderStyle: FolderStyle;
  folderOverrides: Record<string, FolderStyle>;
  widgets: Record<WidgetName, boolean>;
  fahrenheit: boolean;
  showGrid: boolean;
  dockSize: 'standard' | 'compact';
  magnifyDock: boolean;
  wallpaperFit: 'cover' | 'contain';
}

interface AccentTone {
  accent: string;
  soft: string;
}

interface AccentPreset {
  id: AccentId;
  name: string;
  swatch: string;
  light: AccentTone;
  dark: AccentTone;
}

export const accentPresets: AccentPreset[] = [
  {
    id: 'raspberry',
    name: 'Raspberry',
    swatch: '#E84A5F',
    light: { accent: '232 74 95', soft: '255 206 171' },
    dark: { accent: '255 132 124', soft: '76 55 54' },
  },
  {
    id: 'sage',
    name: 'Sage',
    swatch: '#96B49E',
    light: { accent: '98 133 109', soft: '205 224 210' },
    dark: { accent: '150 180 158', soft: '52 74 62' },
  },
  {
    id: 'caramel',
    name: 'Caramel',
    swatch: '#B57A4C',
    light: { accent: '181 122 76', soft: '246 220 184' },
    dark: { accent: '255 206 171', soft: '76 60 46' },
  },
  {
    id: 'coral',
    name: 'Coral',
    swatch: '#FF847C',
    light: { accent: '226 96 89', soft: '255 208 203' },
    dark: { accent: '255 180 173', soft: '80 48 46' },
  },
  {
    id: 'teal',
    name: 'Teal',
    swatch: '#4D786C',
    light: { accent: '77 120 108', soft: '195 222 213' },
    dark: { accent: '123 174 158', soft: '47 66 61' },
  },
  {
    id: 'ink',
    name: 'Ink',
    swatch: '#2A363B',
    light: { accent: '74 91 95', soft: '216 222 222' },
    dark: { accent: '183 193 194', soft: '48 60 64' },
  },
];

export const wallpapers: { id: Exclude<WallpaperId, 'custom'>; name: string; description: string }[] = [
  { id: 'aurora', name: 'Aurora', description: 'Sage, cream and coral light' },
  { id: 'sage', name: 'Meadow', description: 'Quiet sage washes' },
  { id: 'sunset', name: 'Sunset', description: 'Warm cream and coral' },
  { id: 'dusk', name: 'Dusk', description: 'Deep teal evening' },
  { id: 'rose', name: 'Rose', description: 'Soft raspberry haze' },
  { id: 'paper', name: 'Paper', description: 'Minimal warm canvas' },
];

const ACCENT_KEY = 'arcivo-accent';
const WALLPAPER_KEY = 'arcivo-wallpaper';
const CUSTOM_WALLPAPER_KEY = 'arcivo-custom-wallpaper';
const PREFERENCES_KEY = 'arcivo-desktop-preferences';
const defaultPreferences: DesktopPreferences = {
  folderStyle: 'Classic', folderOverrides: {}, widgetLayout: {},
  widgets: { clock: true, calendar: true, weather: true, archive: true },
  fahrenheit: false,
  showGrid: true,
  dockSize: 'standard',
  magnifyDock: true,
  wallpaperFit: 'cover',
};

export function isHexColor(value: string | null): value is `#${string}` {
  return !!value && /^#[\da-f]{6}$/i.test(value);
}

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Appearance is still available for this session.
  }
}

function readAccent(): AccentChoice {
  const stored = readPreference(ACCENT_KEY);
  if (isHexColor(stored)) return stored;
  return accentPresets.find(preset => preset.id === stored)?.id ?? 'raspberry';
}

function readCustomWallpaper(): string | null {
  return readPreference(CUSTOM_WALLPAPER_KEY) || null;
}

function readWallpaper(): WallpaperId {
  const stored = readPreference(WALLPAPER_KEY);
  if (stored === 'custom' && readCustomWallpaper()) return 'custom';
  return wallpapers.some((wallpaper) => wallpaper.id === stored)
    ? (stored as WallpaperId)
    : 'aurora';
}

function readDesktopPreferences(): DesktopPreferences {
  try {
    const value = JSON.parse(readPreference(PREFERENCES_KEY) ?? '{}') as Partial<DesktopPreferences> | null;
    return {
      folderStyle: folderStyles.find(style => style === value?.folderStyle) ?? 'Classic',
      folderOverrides: Object.fromEntries(Object.entries(value?.folderOverrides ?? {}).filter(([, style]) => folderStyles.includes(style))),
      widgetLayout: Object.fromEntries(Object.entries(value?.widgetLayout ?? {}).filter(([, point]) => Number.isFinite(point?.x) && Number.isFinite(point?.y))),
      widgets: {
        clock: value?.widgets?.clock !== false,
        calendar: value?.widgets?.calendar !== false,
        weather: value?.widgets?.weather !== false,
        archive: value?.widgets?.archive !== false,
      },
      fahrenheit: value?.fahrenheit === true,
      showGrid: value?.showGrid !== false,
      dockSize: value?.dockSize === 'compact' ? 'compact' : 'standard',
      magnifyDock: value?.magnifyDock !== false,
      wallpaperFit: value?.wallpaperFit === 'contain' ? 'contain' : 'cover',
    };
  } catch {
    return defaultPreferences;
  }
}

function luminance(rgb: number[]): number {
  const linear = rgb.map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrast(left: number[], right: number[]): number {
  const a = luminance(left) + 0.05;
  const b = luminance(right) + 0.05;
  return Math.max(a, b) / Math.min(a, b);
}

const black = [0, 0, 0];
const white = [255, 255, 255];

function mix(from: number[], to: number[], ratio: number): number[] {
  return from.map((channel, index) => Math.round(channel + (to[index] - channel) * ratio));
}

function readableAccent(seed: number[], neutral: number[], hover: number[], surfaces: number[][]): number[] {
  const minimumContrast = 4.55;
  for (let step = 0; step <= 25; step += 1) {
    const candidate = mix(seed, neutral, step / 25);
    // Accent text appears on plain panels, hover backgrounds, and selected rows and chips.
    const readable = surfaces.every(surface =>
      contrast(candidate, surface) >= minimumContrast &&
      contrast(candidate, mix(surface, candidate, 0.25)) >= minimumContrast &&
      contrast(candidate, mix(surface, hover, 0.15)) >= minimumContrast,
    );
    if (readable) return candidate;
  }
  return neutral;
}

function foregroundOn(fill: number[]): string {
  return (contrast(white, fill) >= contrast(black, fill) ? white : black).join(' ');
}

export function useAppearance(isDark: boolean) {
  const [accent, setAccent] = useState<AccentChoice>(readAccent);
  const [wallpaper, setWallpaperState] = useState<WallpaperId>(readWallpaper);
  const [customWallpaper, setCustomWallpaperState] = useState<string | null>(readCustomWallpaper);
  const [preferences, setPreferences] = useState(readDesktopPreferences);

  useEffect(() => {
    const preset = accentPresets.find((item) => item.id === accent) ?? accentPresets[0];
    const root = document.documentElement;
    const theme = getComputedStyle(root);
    const rgb = (token: string) => theme.getPropertyValue(token).trim().split(/\s+/).map(Number);
    const surfaces = ['--app-bg', '--app-panel', '--app-card'].map(rgb);
    const neutral = isDark ? white : black;
    const tone = isDark ? preset.dark : preset.light;
    const custom = isHexColor(accent);
    const seed = custom ? [1, 3, 5].map(index => parseInt(accent.slice(index, index + 2), 16)) : tone.accent.split(' ').map(Number);
    const fill = readableAccent(seed, neutral, rgb('--app-hover'), surfaces);
    const hoverFill = mix(fill, neutral, 0.14);
    root.style.setProperty('--app-accent', fill.join(' '));
    root.style.setProperty('--app-accent-strong', hoverFill.join(' '));
    root.style.setProperty('--app-accent-soft', custom ? mix(rgb('--app-panel'), seed, 0.22).join(' ') : tone.soft);
    root.style.setProperty('--app-on-accent', foregroundOn(fill));
    root.style.setProperty('--app-on-accent-strong', foregroundOn(hoverFill));
    return () => {
      for (const token of ['--app-accent', '--app-accent-strong', '--app-accent-soft', '--app-on-accent', '--app-on-accent-strong']) {
        root.style.removeProperty(token);
      }
    };
  }, [accent, isDark]);

  useEffect(() => {
    storePreference(ACCENT_KEY, accent);
  }, [accent]);

  useEffect(() => {
    storePreference(WALLPAPER_KEY, wallpaper);
  }, [wallpaper]);

  useEffect(() => {
    storePreference(PREFERENCES_KEY, JSON.stringify(preferences));
  }, [preferences]);

  const updatePreferences = useCallback((changes: Partial<DesktopPreferences>) => {
    setPreferences(current => ({ ...current, ...changes }));
  }, []);
  const setWallpaper = useCallback((next: WallpaperId) => setWallpaperState(next), []);
  const setCustomWallpaper = useCallback((dataUrl: string | null) => {
    setCustomWallpaperState(dataUrl);
    setWallpaperState((current) => dataUrl ? 'custom' : current === 'custom' ? 'aurora' : current);
    try {
      if (dataUrl) {
        localStorage.setItem(CUSTOM_WALLPAPER_KEY, dataUrl);
      } else {
        localStorage.removeItem(CUSTOM_WALLPAPER_KEY);
      }
    } catch {
      // The image is still available for this session.
    }
  }, []);

  return { accent, setAccent, wallpaper, setWallpaper, customWallpaper, setCustomWallpaper, preferences, updatePreferences };
}
