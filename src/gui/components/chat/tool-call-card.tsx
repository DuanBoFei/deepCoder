'use client';

import type { ToolCallState } from '@/gui/hooks/use-stream';
import { Badge } from '@/gui/components/ui/badge';

interface ToolCallCardProps {
  toolCall: ToolCallState;
}

const statusConfig: Record<ToolCallState['status'], { label: string; variant: 'default' | 'success' | 'danger' }> = {
  running: { label: '执行中', variant: 'default' },
  success: { label: '成功', variant: 'success' },
  failed: { label: '失败', variant: 'danger' },
  blocked: { label: '已阻止', variant: 'danger' },
};

export function ToolCallCard({ toolCall }: ToolCallCardProps) {
  const cfg = statusConfig[toolCall.status];

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-sm">
      {toolCall.status === 'running' && (
        <span className="h-2.5 w-2.5 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin shrink-0" />
      )}
      <span className="text-[var(--color-fg)] truncate">{toolCall.displayName}</span>
      <Badge variant={cfg.variant} size="sm">
        {cfg.label}
      </Badge>
      {toolCall.elapsed !== undefined && (
        <span className="text-xs text-[var(--color-fg-muted)] ml-auto tabular-nums">
          {toolCall.elapsed}ms
        </span>
      )}
    </div>
  );
}
