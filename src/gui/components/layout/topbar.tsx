'use client';

import { Badge } from '@/gui/components/ui/badge';
import { Toggle } from '@/gui/components/ui/toggle';
import type { TaskState } from '@/lib/types';

interface TopbarProps {
  agentState: TaskState;
  tokenUsed: number;
  tokenMax: number;
  theme: 'light' | 'dark';
  onThemeChange: (theme: 'light' | 'dark') => void;
}

const stateLabels: Record<TaskState, string> = {
  idle: '就绪',
  planning: '规划中',
  'plan-review': '待审批',
  acting: '执行中',
  paused: '已暂停',
  'diff-review': '审阅中',
  completed: '已完成',
  failed: '错误',
};

const stateVariants: Record<TaskState, 'default' | 'accent' | 'success' | 'warn' | 'danger'> = {
  idle: 'default',
  planning: 'accent',
  'plan-review': 'warn',
  acting: 'accent',
  paused: 'warn',
  'diff-review': 'warn',
  completed: 'success',
  failed: 'danger',
};

const isBusy = (s: TaskState) => s === 'planning' || s === 'acting';

function formatTokens(used: number): string {
  if (used >= 1000) {
    return `${(used / 1000).toFixed(1)}K`;
  }
  return String(used);
}

export function Topbar({ agentState, tokenUsed, tokenMax, theme, onThemeChange }: TopbarProps) {
  return (
    <header
      style={{ height: 'var(--topbar-height)' }}
      className="flex items-center justify-between px-4 border-b border-[var(--color-border)] bg-[var(--color-surface)] shrink-0"
    >
      <div className="flex items-center gap-3">
        <span className="font-semibold text-sm text-[var(--color-fg)]">DeepCoder</span>
        <Badge variant={stateVariants[agentState]} size="sm">
          <span className="flex items-center gap-1.5">
            {isBusy(agentState) && (
              <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
            )}
            {stateLabels[agentState]}
          </span>
        </Badge>
      </div>

      <div className="flex items-center gap-3">
        <span className="text-xs text-[var(--color-fg-muted)] tabular-nums">
          {formatTokens(tokenUsed)} / {formatTokens(tokenMax)}
        </span>
        <Toggle
          options={[
            { value: 'light', label: '亮' },
            { value: 'dark', label: '暗' },
          ]}
          value={theme}
          onChange={onThemeChange}
        />
      </div>
    </header>
  );
}
