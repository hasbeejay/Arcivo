import { useEffect, useState } from 'react';

export type Theme = 'system' | 'light' | 'dark';

function readTheme(): Theme {
  try {
    const stored = localStorage.getItem('arcivo-theme');
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const isDark = theme === 'system' ? systemDark : theme === 'dark';

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => setSystemDark(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem('arcivo-theme', theme);
    } catch {
      // Theme changes still apply for this session.
    }
  }, [theme]);

  return {
    theme,
    isDark,
    setTheme,
    toggleTheme: () => setTheme(isDark ? 'light' : 'dark'),
  };
}
