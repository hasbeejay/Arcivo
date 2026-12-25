import { FolderPicker } from './FolderIcons';
import { SymbolIcon } from './SymbolIcon';
import { useState } from 'react';
import { Check, Folder, PanelsTopLeft, Grid2X2, Image, ImagePlus, Monitor, Moon, Pipette, Sun, Trash2 } from 'lucide-react';
import { widgetLabels, type WidgetName, accentPresets, isHexColor, wallpapers, type AccentChoice, type DesktopPreferences, type WallpaperId } from '../hooks/useAppearance';
import type { Theme } from '../hooks/useTheme';
import { Panel, SectionTitle, settingsButton } from './SettingsControls';

interface AppearanceSettingsProps {
  theme: Theme;
  accent: AccentChoice;
  wallpaper: WallpaperId;
  customWallpaper: string | null;
  preferences: DesktopPreferences;
  onThemeChange: (theme: Theme) => void;
  onAccentChange: (accent: AccentChoice) => void;
  onWallpaperChange: (wallpaper: WallpaperId) => void;
  onCustomWallpaperChange: (dataUrl: string | null) => void;
  onPreferencesChange: (changes: Partial<DesktopPreferences>) => void;
}

const themes = [
  { id: 'system', label: 'System', icon: Monitor, sample: 'linear-gradient(110deg,#f6eee3 48%,#303d4d 48%)' },
  { id: 'light', label: 'Light', icon: Sun, sample: '#f6eee3' },
  { id: 'dark', label: 'Dark', icon: Moon, sample: '#303d4d' },
] as const;

const wallpaperSwatches = {
  aurora: 'linear-gradient(130deg, #96b49e, #ffceab 55%, #ff847c)',
  sage: 'linear-gradient(130deg, #d8e8d9, #96b49e)',
  sunset: 'linear-gradient(130deg, #ffceab, #ff847c)',
  dusk: 'linear-gradient(130deg, #4d786c, #2a363b)',
  rose: 'linear-gradient(130deg, #f8d9dc, #e84a5f)',
  paper: 'linear-gradient(130deg, #fffaf3, #e9ddc9)',
};

const selected = 'border-app-accent/60 bg-app-accent/5 ring-1 ring-app-accent/20';
const idle = 'border-app-border/15 hover:border-app-accent/45';

export function AppearanceSettings({
  theme, accent, wallpaper, customWallpaper, preferences, onThemeChange, onAccentChange,
  onWallpaperChange, onCustomWallpaperChange, onPreferencesChange,
}: AppearanceSettingsProps) {
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const customAccent = isHexColor(accent);
  const swatch = customAccent ? accent : accentPresets.find(preset => preset.id === accent)?.swatch ?? '#E84A5F';

  const uploadWallpaper = async (file: File) => {
    if (!file.type.startsWith('image/') || file.size > 4_000_000) {
      setMessage('Choose an image under 4 MB.');
      return;
    }
    setUploading(true);
    setMessage('');
    const reader = new FileReader();
    reader.onerror = () => { setMessage('Could not read that image.'); setUploading(false); };
    reader.onload = async () => {
      try {
        if (typeof reader.result !== 'string') throw new Error('Image is unavailable.');
        const image = new window.Image();
        image.src = reader.result;
        await image.decode();
        onCustomWallpaperChange(reader.result);
      } catch {
        setMessage('Choose an image your browser can display.');
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-3">
      <Panel>
        <SectionTitle icon={Monitor} title="Theme" />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {themes.map(({ id, label, icon: Icon, sample }) => (
            <button type="button" key={id} aria-pressed={theme === id} onClick={() => onThemeChange(id)}
              className={`rounded-lg border p-1.5 text-left ${theme === id ? selected : idle}`}>
              <span aria-hidden="true" className="relative block h-11 overflow-hidden rounded-md border border-app-border/10" style={{ background: sample }}>
                <span className="absolute bottom-2 left-1/2 h-1.5 w-1/2 -translate-x-1/2 rounded-md" style={{ backgroundColor: swatch }} />
                <span className="absolute left-2 top-2 h-4 w-1/2 rounded border border-white/50 bg-white/20" />
              </span>
              <span className="mt-1.5 flex items-center gap-1 px-0.5 text-xs font-semibold text-app-text"><SymbolIcon icon={Icon} size={16} />{label}{theme === id && <Check size={13} className="ml-auto text-app-accent" />}</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel>
        <SectionTitle icon={Pipette} title="Accent color" />
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Accent presets">
          {accentPresets.map(color => (
            <button type="button" key={color.id} aria-pressed={accent === color.id} onClick={() => onAccentChange(color.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium text-app-text ${accent === color.id ? selected : idle}`}>
              <span className="h-3.5 w-3.5 rounded-full border border-app-border/15" style={{ backgroundColor: color.swatch }} />{color.name}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-app-border/10 pt-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-app-text">
            <input type="color" value={swatch} onChange={event => { if (isHexColor(event.target.value)) onAccentChange(event.target.value); }}
              onInput={event => { if (isHexColor(event.currentTarget.value)) onAccentChange(event.currentTarget.value); }}
              className="h-7 w-9 cursor-pointer rounded-md border border-app-border/15 bg-app-panel p-0.5" /> Custom accent
            <span className="font-mono font-normal text-app-muted">{swatch.toUpperCase()}</span>
          </label>
          {customAccent && <button type="button" className={settingsButton} onClick={() => onAccentChange('raspberry')}>Reset accent</button>}
        </div>
      </Panel>

      <Panel>
        <SectionTitle icon={Folder} title="Folder icons" />
        <p className="my-2 text-xs text-app-muted">Choose a default. Right-click a folder to customize it individually.</p>
        <FolderPicker color={swatch} value={preferences.folderStyle} change={folderStyle => onPreferencesChange({ folderStyle })} />
      </Panel>

      <Panel>
        <SectionTitle icon={PanelsTopLeft} title="Desktop widgets" />
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs font-medium text-app-text">
          {(Object.keys(widgetLabels) as WidgetName[]).map(key => (
            <label key={key} className="flex items-center gap-2">
              <input type="checkbox" checked={preferences.widgets[key]} className="h-4 w-4 accent-app-accent"
                onChange={event => onPreferencesChange({ widgets: { ...preferences.widgets, [key]: event.target.checked } })} />
              {widgetLabels[key]}
            </label>
          ))}
        </div>
        <button type="button" className={settingsButton + ' mt-3'} onClick={() => onPreferencesChange({ widgetLayout: {} })}>Reset widget positions</button>
        {preferences.widgets.weather && <label className="mt-3 flex items-center justify-between text-xs text-app-muted">
          Temperature
          <select value={preferences.fahrenheit ? 'F' : 'C'} onChange={event => onPreferencesChange({ fahrenheit: event.target.value === 'F' })}
            className="rounded-lg border border-app-border/15 bg-app-panel px-2 py-1 text-app-text">
            <option value="C">Celsius</option><option value="F">Fahrenheit</option>
          </select>
        </label>}
      </Panel>

      <Panel>
        <SectionTitle icon={Grid2X2} title="Desktop & dock" />
        <div className="mt-3 space-y-3 text-xs text-app-text">
          <label className="flex items-center justify-between gap-3"><span className="font-medium">Show desktop grid</span>
            <input type="checkbox" checked={preferences.showGrid} onChange={event => onPreferencesChange({ showGrid: event.target.checked })} className="h-4 w-4 accent-app-accent" />
          </label>
          <label className="flex items-center justify-between gap-3"><span className="font-medium">Magnify dock on hover</span>
            <input type="checkbox" checked={preferences.magnifyDock} onChange={event => onPreferencesChange({ magnifyDock: event.target.checked })} className="h-4 w-4 accent-app-accent" />
          </label>
          <label className="flex items-center justify-between gap-3"><span className="font-medium">Dock icon size</span>
            <select value={preferences.dockSize} onChange={event => onPreferencesChange({ dockSize: event.target.value === 'compact' ? 'compact' : 'standard' })} className="rounded-md border border-app-border/15 bg-app-panel px-2 py-1.5">
              <option value="standard">Standard</option><option value="compact">Compact</option>
            </select>
          </label>
        </div>
      </Panel>

      <Panel>
        <SectionTitle icon={Image} title="Wallpaper" />
        <div className="mt-3 grid grid-cols-2 gap-2 min-[470px]:grid-cols-3">
          {wallpapers.map(item => (
            <button type="button" key={item.id} aria-pressed={wallpaper === item.id} onClick={() => onWallpaperChange(item.id)}
              className={`rounded-lg border p-1.5 text-left ${wallpaper === item.id ? selected : idle}`}>
              <span className="block h-9 rounded-md" style={{ background: wallpaperSwatches[item.id] }} />
              <span className="mt-1 flex items-center justify-between text-xs font-medium text-app-text">{item.name}{wallpaper === item.id && <Check size={12} className="text-app-accent" />}</span>
            </button>
          ))}
          {customWallpaper && (
            <button type="button" aria-pressed={wallpaper === 'custom'} onClick={() => onWallpaperChange('custom')}
              className={`rounded-lg border p-1.5 text-left ${wallpaper === 'custom' ? selected : idle}`}>
              <img src={customWallpaper} alt="" className="h-9 w-full rounded-md object-cover" /><span className="mt-1 block text-xs font-medium text-app-text">Custom image</span>
            </button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className={`${settingsButton} relative cursor-pointer focus-within:ring-2 focus-within:ring-app-accent/50`}>
            <ImagePlus size={15} />{uploading ? 'Opening image…' : customWallpaper ? 'Replace image' : 'Upload image'}
            <input type="file" accept="image/*" disabled={uploading} className="sr-only" onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void uploadWallpaper(file);
            }} />
          </label>
          {customWallpaper && <button type="button" className={settingsButton} onClick={() => { onCustomWallpaperChange(null); setMessage(''); }}><Trash2 size={14} />Remove image</button>}
        </div>
        {customWallpaper && (
          <label className="mt-3 flex items-center justify-between gap-2 text-xs font-medium text-app-text">Custom image fit
            <select value={preferences.wallpaperFit} onChange={event => onPreferencesChange({ wallpaperFit: event.target.value === 'contain' ? 'contain' : 'cover' })} className="rounded-md border border-app-border/15 bg-app-panel px-2 py-1.5">
              <option value="cover">Fill desktop</option><option value="contain">Fit entire image</option>
            </select>
          </label>
        )}
        {message && <p role="alert" className="mt-2 text-xs text-app-muted">{message}</p>}
      </Panel>
    </div>
  );
}
