'use client';

import { Button } from '@/gui/components/ui/button';

interface DiffControlsProps {
  pendingCount: number;
  totalCount: number;
  onAccept: () => void;
  onReject: () => void;
  onAcceptAll: () => void;
}

export function DiffControls({
  pendingCount,
  totalCount,
  onAccept,
  onReject,
  onAcceptAll,
}: DiffControlsProps) {
  const currentStatus = pendingCount === totalCount
    ? 'pending'
    : pendingCount > 0
      ? 'partial'
      : 'done';

  return (
    <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="text-xs text-[var(--color-fg-muted)]">
        {currentStatus === 'pending' && `${pendingCount} 个文件待审阅`}
        {currentStatus === 'partial' && `剩余 ${pendingCount} 个文件待审阅`}
        {currentStatus === 'done' && '所有文件已审阅'}
      </div>
      <div className="flex items-center gap-2">
        <Button variant="success" size="sm" onClick={onAccept}>
          批准
        </Button>
        <Button variant="danger" size="sm" onClick={onReject}>
          拒绝
        </Button>
        {totalCount > 10 && pendingCount > 0 && (
          <Button variant="outline" size="sm" onClick={onAcceptAll}>
            全部批准
          </Button>
        )}
      </div>
    </div>
  );
}
