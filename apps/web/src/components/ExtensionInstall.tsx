import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Chrome, Copy, Download, Puzzle, ShieldCheck, X } from 'lucide-react';

export const EXTENSION_DOWNLOAD_PATH = '/downloads/arcivo-extension.zip';
export const EXTENSION_DOWNLOAD_FILENAME = 'arcivo-extension.zip';

interface ExtensionInstallContextValue {
  /** Starts the download immediately and opens the install instructions. */
  downloadAndShow: () => void;
  /** Opens the install instructions without triggering another download. */
  showInstructions: (options?: { downloaded?: boolean }) => void;
  close: () => void;
}

const ExtensionInstallContext = createContext<ExtensionInstallContextValue>({
  downloadAndShow: () => triggerExtensionDownload(),
  showInstructions: () => undefined,
  close: () => undefined,
});

export function triggerExtensionDownload(): void {
  const link = document.createElement('a');
  link.href = EXTENSION_DOWNLOAD_PATH;
  link.download = EXTENSION_DOWNLOAD_FILENAME;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function ExtensionInstallProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const close = useCallback(() => setOpen(false), []);
  const showInstructions = useCallback((options?: { downloaded?: boolean }) => {
    setDownloaded(Boolean(options?.downloaded));
    setOpen(true);
  }, []);
  const downloadAndShow = useCallback(() => {
    triggerExtensionDownload();
    setDownloaded(true);
    setOpen(true);
  }, []);

  const value = useMemo(
    () => ({ downloadAndShow, showInstructions, close }),
    [downloadAndShow, showInstructions, close],
  );

  return (
    <ExtensionInstallContext.Provider value={value}>
      {children}
      <ExtensionInstallDialog
        open={open}
        downloaded={downloaded}
        onClose={close}
        onDownload={downloadAndShow}
      />
    </ExtensionInstallContext.Provider>
  );
}

export function useExtensionInstall(): ExtensionInstallContextValue {
  return useContext(ExtensionInstallContext);
}

function copyText(value: string, fallbackTarget: HTMLElement | null): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(value).catch(() => fallbackCopy(value, fallbackTarget));
  }
  return Promise.resolve(fallbackCopy(value, fallbackTarget));
}

function fallbackCopy(value: string, fallbackTarget: HTMLElement | null): void {
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  (fallbackTarget ?? document.body).appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  textarea.remove();
  if (!ok) throw new Error('Copy failed');
}

function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3 rounded-xl border border-app-border/10 bg-app-card/50 p-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-app-accent/12 text-[11px] font-bold text-app-accent">
        {number}
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-semibold leading-snug text-app-text">{title}</p>
        <div className="mt-0.5 text-[11px] leading-relaxed text-app-muted">{children}</div>
      </div>
    </li>
  );
}

function ExtensionInstallDialog({
  open,
  downloaded,
  onClose,
  onDownload,
}: {
  open: boolean;
  downloaded: boolean;
  onClose: () => void;
  onDownload: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 60);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const copyExtensionsPage = async () => {
    try {
      await copyText('chrome://extensions', document.body);
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="extension-install"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[250] flex items-center justify-center bg-brand-ink-950/55 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="extension-install-title"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="relative max-h-[min(92dvh,780px)] w-full max-w-[530px] overflow-y-auto rounded-[26px] border border-app-border/15 bg-app-panel text-app-text shadow-2xl">
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close extension install instructions"
              className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full border border-app-border/10 bg-app-card/60 text-app-muted transition-colors hover:bg-app-hover/10 hover:text-app-text">
              <X className="h-3.5 w-3.5" />
            </button>

            <div className="p-5 sm:p-6">
              <div className="flex items-start gap-3 pr-8">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-berry-600 via-brand-berry-500 to-brand-coral-400 text-white shadow-lg shadow-brand-berry-600/25">
                  <Chrome className="h-5 w-5" />
                </span>
                <div>
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-app-accent">
                    <Puzzle className="h-3 w-3" /> Arcivo for Chrome
                  </p>
                  <h2
                    id="extension-install-title"
                    className="mt-1 text-[22px] font-extrabold leading-tight tracking-tight text-app-text">
                    Add Arcivo to your browser
                  </h2>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-app-muted">
                    Save any page, link, image or selection to this archive in one click — with live previews,
                    folders, tags and collections.
                  </p>
                </div>
              </div>

              {downloaded ? (
                <div
                  role="status"
                  className="mt-4 flex items-start gap-2 rounded-xl border border-brand-sage-500/25 bg-brand-sage-500/10 px-3 py-2.5 text-[11.5px] leading-relaxed text-brand-sage-800 dark:text-brand-sage-200">
                  <Check className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <strong>Download started.</strong> Look for{' '}
                    <code className="rounded bg-app-card/70 px-1 py-0.5 font-mono text-[10.5px]">
                      {EXTENSION_DOWNLOAD_FILENAME}
                    </code>{' '}
                    in your Downloads folder, then follow the steps below.
                  </span>
                </div>
              ) : (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-app-accent/20 bg-app-accent/10 px-3 py-2.5 text-[11.5px] leading-relaxed text-app-muted">
                  <Download className="mt-0.5 h-4 w-4 shrink-0 text-app-accent" />
                  <span>
                    Download the extension zip, unzip it, then load the folder in Chrome using the steps below.
                  </span>
                </div>
              )}

              <ol className="mt-4 space-y-2.5">
                <Step number={1} title="Unzip the download">
                  Find{' '}
                  <code className="rounded bg-app-bg/70 px-1 py-0.5 font-mono text-[10px]">
                    {EXTENSION_DOWNLOAD_FILENAME}
                  </code>{' '}
                  in your Downloads folder and extract it. You&apos;ll get an{' '}
                  <code className="rounded bg-app-bg/70 px-1 py-0.5 font-mono text-[10px]">
                    arcivo-extension
                  </code>{' '}
                  folder with a{' '}
                  <code className="rounded bg-app-bg/70 px-1 py-0.5 font-mono text-[10px]">
                    manifest.json
                  </code>{' '}
                  inside.
                </Step>
                <Step number={2} title="Open Chrome extensions">
                  <span className="flex flex-wrap items-center gap-2">
                    Visit
                    <code className="rounded bg-app-bg/70 px-1.5 py-0.5 font-mono text-[10.5px] text-app-text">
                      chrome://extensions
                    </code>
                    in Chrome (or the same page in Edge, Brave, Arc or any Chromium browser).
                    <button
                      type="button"
                      onClick={() => void copyExtensionsPage()}
                      className="inline-flex items-center gap-1 rounded-md border border-app-border/15 bg-app-card/70 px-1.5 py-0.5 text-[10px] font-semibold text-app-text transition-colors hover:bg-app-hover/10">
                      {copied ? <Check className="h-3 w-3 text-brand-sage-600" /> : <Copy className="h-3 w-3" />}
                      {copied ? 'Copied' : 'Copy address'}
                    </button>
                  </span>
                </Step>
                <Step number={3} title="Turn on Developer mode">
                  Toggle <strong className="font-semibold text-app-text">Developer mode</strong> on in the
                  top-right corner of the extensions page.
                </Step>
                <Step number={4} title="Load unpacked">
                  Click <strong className="font-semibold text-app-text">Load unpacked</strong>, select the
                  extracted <code className="rounded bg-app-bg/70 px-1 py-0.5 font-mono text-[10px]">arcivo-extension</code>{' '}
                  folder, and pin Arcivo from Chrome&apos;s puzzle-piece menu in your toolbar.
                </Step>
                <Step number={5} title="Sign in and start saving">
                  Open the Arcivo popup and sign in with your Arcivo account. Your folders, tags and library
                  sync automatically — then click Arcivo on any page to save it.
                </Step>
              </ol>

              <div className="mt-4 flex gap-2 rounded-xl border border-app-border/10 bg-app-bg/60 px-3 py-2.5 text-[10.5px] leading-relaxed text-app-subtle">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-sage-600" />
                <p>
                  Chrome doesn&apos;t allow websites to install extensions silently. Loading unpacked is a
                  one-time step in Chrome&apos;s own extensions page for your security.
                </p>
              </div>

              <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 flex flex-col-reverse gap-2 border-t border-app-border/10 bg-app-panel/95 px-5 py-3.5 backdrop-blur sm:-mx-6 sm:-mb-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <button
                  type="button"
                  onClick={onDownload}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-app-border/15 bg-app-card/60 px-4 py-2.5 text-[12px] font-semibold text-app-text transition-colors hover:bg-app-hover/5">
                  <Download className="h-3.5 w-3.5" />
                  {downloaded ? 'Download again' : 'Download extension'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="arcivo-primary inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[12px] font-semibold shadow-lg shadow-brand-berry-600/20 transition-transform hover:-translate-y-0.5">
                  Done <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
