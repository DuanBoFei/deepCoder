'use client';

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import type { TaskState } from '@/lib/types';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
  setTheme: (t: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  toggle: () => {},
  setTheme: () => {},
});

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('dark');

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    document.documentElement.setAttribute('data-theme', t);
  }, []);

  const toggle = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, toggle, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

/* ---- Agent State ---- */

interface AgentStateValue {
  state: TaskState;
  tokenUsed: number;
  tokenMax: number;
  setAgentState: (state: Partial<AgentStateValue>) => void;
}

const AgentStateContext = createContext<AgentStateValue>({
  state: 'idle',
  tokenUsed: 0,
  tokenMax: 200000,
  setAgentState: () => {},
});

export function useAgentState(): AgentStateValue {
  return useContext(AgentStateContext);
}

export function AgentStateProvider({ children }: { children: ReactNode }) {
  const [agentState, setAgentStateInternal] = useState<Omit<AgentStateValue, 'setAgentState'>>({
    state: 'idle',
    tokenUsed: 0,
    tokenMax: 200000,
  });

  const setAgentState = useCallback((partial: Partial<AgentStateValue>) => {
    setAgentStateInternal((prev) => ({ ...prev, ...partial }));
  }, []);

  return (
    <AgentStateContext.Provider value={{ ...agentState, setAgentState }}>
      {children}
    </AgentStateContext.Provider>
  );
}

/* ---- Combined Provider ---- */

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <AgentStateProvider>
        {children}
      </AgentStateProvider>
    </ThemeProvider>
  );
}
