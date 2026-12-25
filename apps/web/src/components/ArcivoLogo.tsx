import { Bookmark } from 'lucide-react';

export function ArcivoLogo({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`flex shrink-0 items-center justify-center rounded-[35%] bg-gradient-to-tr from-brand-berry-600 via-brand-berry-500 to-brand-coral-400 text-white shadow-lg shadow-brand-berry-600/25 ${className}`}>
      <Bookmark size={size / 2} />
    </span>
  );
}
