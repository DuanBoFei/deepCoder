'use client';

import type { ChangeState } from '@/gui/hooks/use-diff';
import { Badge } from '@/gui/components/ui/badge';

interface DiffFileListProps {
  changes: ChangeState[];
  activeIndex: number;
  onSelect: (index: number) => void;
}

const statusIcons: Record<ChangeState['status'], string> = {
  pending: '○',
  accepted: '✓',
  rejected: '✗',
};

const statusColors: Record<ChangeState['status'], string> = {
  pending: 'text-[var(--color-fg-muted)]',
  accepted: 'text-[var(--color-success)]',
  rejected: 'text-[var(--color-danger)]',
};

export function DiffFileList({ changes, activeIndex, onSelect }: DiffFileListProps) {
  return (
    <div className="shrink-0 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
      <div className="text-xs font-medium text-[var(--color-fg-muted)] uppercase mb-2">
        变更文件 ({changes.length})
      </div>
      <div className="space-y-0.5 max-h-[200px] overflow-y-auto">
        {changes.map((change, i) => (
          <button
            key={change.diff.filePath}
            type="button"
            onClick={() => onSelect(i)}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-xs text-left transition-colors ${
              i === activeIndex
                ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                : 'text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)]'
            }`}
          >
            <span className={`shrink-0 text-sm ${statusColors[change.status]}`}>
              {statusIcons[change.status]}
            </span>
            <span className="truncate flex-1">{change.diff.filePath}</span>
            <span className="flex items-center gap-1 shrink-0">
              <Badge variant="success" size="sm">+{change.diff.addedLines}</Badge>
              <Badge variant="danger" size="sm">-{change.diff.removedLines}</Badge>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
