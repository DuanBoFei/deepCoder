'use client';

import type { ChangeState } from '@/gui/hooks/use-diff';
import { DiffViewer } from '@/gui/components/diff/diff-viewer';
import { DiffFileList } from '@/gui/components/diff/diff-file-list';
import { DiffControls } from '@/gui/components/diff/diff-controls';

interface DiffPanelProps {
  changes: ChangeState[];
  activeIndex: number;
  pendingCount: number;
  onSelectFile: (index: number) => void;
  onAccept: (index: number) => void;
  onReject: (index: number) => void;
  onAcceptAll: () => void;
}

export function DiffPanel({
  changes,
  activeIndex,
  pendingCount,
  onSelectFile,
  onAccept,
  onReject,
  onAcceptAll,
}: DiffPanelProps) {
  if (changes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-[var(--color-fg-muted)]">
        无待审阅的变更
      </div>
    );
  }

  const active = changes[activeIndex];
  if (!active) return null;

  return (
    <div className="flex flex-col h-full">
      <DiffControls
        pendingCount={pendingCount}
        totalCount={changes.length}
        onAccept={() => onAccept(activeIndex)}
        onReject={() => onReject(activeIndex)}
        onAcceptAll={onAcceptAll}
      />
      <DiffFileList
        changes={changes}
        activeIndex={activeIndex}
        onSelect={onSelectFile}
      />
      <div className="flex-1 overflow-hidden">
        <DiffViewer diff={active.diff} />
      </div>
    </div>
  );
}
