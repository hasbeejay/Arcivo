import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { DesktopPreferences, WallpaperId } from '../hooks/useAppearance';

interface Wallpaper {
  id: WallpaperId;
  image: string | null;
}

function WallpaperLayer({ id, image }: Wallpaper) {
  return (
    <div
      data-wallpaper={id}
      style={image ? { backgroundImage: `url("${image}")` } : undefined}
      className="desktop-wallpaper absolute inset-0">
      {id === 'aurora' && (
        <>
          <span className="desktop-orb desktop-orb-sage" />
          <span className="desktop-orb desktop-orb-cream" />
          <span className="desktop-orb desktop-orb-coral" />
        </>
      )}
    </div>
  );
}

export function DesktopWallpaper({ id, image, showGrid, wallpaperFit }: Wallpaper & Pick<DesktopPreferences, 'showGrid' | 'wallpaperFit'>) {
  const currentImage = id === 'custom' ? image : null;
  const previous = useRef<Wallpaper>({ id, image: currentImage });
  const sequence = useRef(0);
  const [outgoing, setOutgoing] = useState<{ wallpaper: Wallpaper; key: number } | null>(null);

  useLayoutEffect(() => {
    const old = previous.current;
    if (old.id === id && old.image === currentImage) return;
    previous.current = { id, image: currentImage };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOutgoing(null);
    } else {
      setOutgoing({ wallpaper: old, key: ++sequence.current });
    }
  }, [id, currentImage]);

  return (
    <div aria-hidden="true" style={{ '--wallpaper-fit': wallpaperFit } as CSSProperties} className="desktop-wallpaper-layer pointer-events-none absolute inset-0">
      <WallpaperLayer id={id} image={currentImage} />
      {outgoing && (
        <div key={outgoing.key} className="desktop-wallpaper-outgoing absolute inset-0"
          onAnimationEnd={() => setOutgoing(current => current === outgoing ? null : current)}>
          <WallpaperLayer {...outgoing.wallpaper} />
        </div>
      )}
      {showGrid && <span className="desktop-grid" />}
    </div>
  );
}
