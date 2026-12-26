import { Link } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import './public.css';

export function Wordmark() {
  return (
    <Link className="wordmark" to="/" aria-label="Arcivo home">
      <svg width="34" height="36" viewBox="0 0 34 36" fill="currentColor" aria-hidden="true">
        <path d="M2 10Q2 8 4 7L18 1Q20 0 20 3V5L8 10Q6 11 6 14V29L2 31Z" />
        <path d="M9 15Q9 13 11 12L25 6Q27 5 27 8V10L16 15Q14 16 14 19V32L9 34Z" />
        <path d="M17 20Q17 18 19 17L31 12Q33 11 33 14V35L25 31L17 35Z" />
      </svg>
      Arcivo
    </Link>
  );
}

export function ThemeSwitch() {
  const { isDark, toggleTheme } = useTheme();
  const Icon = isDark ? Sun : Moon;
  return (
    <button
      className="theme-switch"
      type="button"
      aria-label={isDark ? 'Use light mode' : 'Use dark mode'}
      onClick={toggleTheme}
    >
      <Icon size={18} />
    </button>
  );
}

export function Keepsakes() {
  return (
    <div aria-hidden="true" className="keepsakes">
      <div className="paper-folder">
        <i />
        <b />
      </div>
      <div className="record">
        <i />
      </div>
      <div className="photograph">
        <i />
      </div>
      <div className="memo">
        <svg viewBox="0 0 100 100" fill="none" stroke="#284b87" strokeWidth="3" strokeLinecap="round">
          <path d="M47 74C-8 36 30 16 47 44C77 3 97 40 47 74ZM29 81Q50 73 73 75M41 85L62 81" />
        </svg>
      </div>
    </div>
  );
}
