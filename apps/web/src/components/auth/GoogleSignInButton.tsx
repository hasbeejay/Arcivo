import { useEffect, useRef, useState } from 'react';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => void;
  isDark: boolean;
  disabled?: boolean;
}

export function GoogleSignInButton({ onCredential, isDark, disabled }: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  const [scriptReady, setScriptReady] = useState(false);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    if (window.google?.accounts?.id) {
      setScriptReady(true);
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-arcivo-gsi]');
    if (existing) {
      const handleLoad = () => setScriptReady(true);
      existing.addEventListener('load', handleLoad);
      return () => existing.removeEventListener('load', handleLoad);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.arcivoGsi = 'true';
    script.addEventListener('load', () => setScriptReady(true));
    document.head.appendChild(script);
  }, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const update = () => {
      setWidth(Math.max(200, Math.min(400, Math.floor(element.clientWidth))));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !scriptReady || !containerRef.current || !window.google?.accounts?.id || width < 200) {
      return;
    }

    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (response) => callbackRef.current(response.credential),
      ux_mode: 'popup',
    });

    containerRef.current.innerHTML = '';
    window.google.accounts.id.renderButton(containerRef.current, {
      type: 'standard',
      theme: isDark ? 'filled_black' : 'outline',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      logo_alignment: 'center',
      width,
    });
  }, [scriptReady, isDark, width]);

  if (!GOOGLE_CLIENT_ID) return null;

  return (
    <div className={scriptReady ? 'mt-5' : 'invisible h-0 overflow-hidden'}>
      <div className="mb-4 flex items-center gap-3 text-xs text-app-muted">
        <span className="h-px flex-1 bg-app-border/10" />or<span className="h-px flex-1 bg-app-border/10" />
      </div>
      <div ref={containerRef}
        className={`flex min-h-[44px] justify-center overflow-hidden rounded-full ${disabled ? 'pointer-events-none opacity-60' : ''}`}
      />
    </div>
  );
}
