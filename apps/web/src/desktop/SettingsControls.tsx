import { SymbolIcon } from './SymbolIcon';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export const settingsInput = 'min-w-0 w-full rounded-lg border border-app-control bg-app-panel px-3 py-2 text-sm text-app-text outline-none focus:border-app-accent/60 focus:ring-2 focus:ring-app-accent/15';
export const settingsButton = 'arcivo-secondary inline-flex items-center justify-center gap-1.5 rounded-lg border border-app-control px-3 py-2 text-xs font-semibold text-app-text hover:bg-app-hover/10';
export const settingsSubmit = 'arcivo-primary rounded-lg px-3 py-2 text-xs font-semibold';

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-app-border/10 bg-app-card p-3.5 ${className}`}>{children}</section>;
}

export function SectionTitle({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <SymbolIcon icon={Icon} size={28} />
      <h4 className="text-sm font-semibold text-app-text">{title}</h4>
    </div>
  );
}
