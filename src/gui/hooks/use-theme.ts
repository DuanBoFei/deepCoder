'use client';

import { useTheme as useThemeContext } from '@/gui/app/providers';

interface ThemeHook {
  theme: 'light' | 'dark';
  toggle: () => void;
  setTheme: (t: 'light' | 'dark') => void;
}

export function useTheme(): ThemeHook {
  return useThemeContext();
}
