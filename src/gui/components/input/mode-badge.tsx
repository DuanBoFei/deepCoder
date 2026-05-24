'use client';

import type { TaskState } from '@/lib/types';
import { Badge } from '@/gui/components/ui/badge';

interface ModeBadgeProps {
  state: TaskState;
}

const modeConfig: Record<TaskState, { label: string; variant: 'default' | 'accent' | 'success' | 'warn' | 'danger' }> = {
  idle: { label: '就绪', variant: 'default' },
  planning: { label: 'Plan', variant: 'accent' },
  'plan-review': { label: '审阅计划', variant: 'warn' },
  acting: { label: 'Act', variant: 'accent' },
  paused: { label: '已暂停', variant: 'warn' },
  'diff-review': { label: '审阅变更', variant: 'warn' },
  completed: { label: '完成', variant: 'success' },
  failed: { label: '错误', variant: 'danger' },
};

export function ModeBadge({ state }: ModeBadgeProps) {
  const cfg = modeConfig[state];
  const isBusy = state === 'planning' || state === 'acting';

  return (
    <Badge variant={cfg.variant} size="sm">
      <span className="flex items-center gap-1.5">
        {isBusy && (
          <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
        )}
        {cfg.label}
      </span>
    </Badge>
  );
}
