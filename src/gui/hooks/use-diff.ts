'use client';

import { useState, useCallback } from 'react';
import type { UnifiedDiff } from '@/tools/types';

export interface ChangeState {
  diff: UnifiedDiff;
  status: 'pending' | 'accepted' | 'rejected';
}

interface UseDiffReturn {
  changes: ChangeState[];
  activeIndex: number;
  setActive: (index: number) => void;
  accept: (index: number) => void;
  reject: (index: number) => void;
  acceptAll: () => void;
  setChanges: (diffs: UnifiedDiff[]) => void;
  pendingCount: number;
}

export function useDiff(): UseDiffReturn {
  const [changes, setChangesState] = useState<ChangeState[]>([]);
  const [activeIndex, setActive] = useState(0);

  const setChanges = useCallback((diffs: UnifiedDiff[]) => {
    setChangesState(diffs.map((diff) => ({ diff, status: 'pending' })));
    setActive(0);
  }, []);

  const accept = useCallback((index: number) => {
    setChangesState((prev) =>
      prev.map((c, i) => (i === index ? { ...c, status: 'accepted' as const } : c)),
    );
  }, []);

  const reject = useCallback((index: number) => {
    setChangesState((prev) =>
      prev.map((c, i) => (i === index ? { ...c, status: 'rejected' as const } : c)),
    );
  }, []);

  const acceptAll = useCallback(() => {
    setChangesState((prev) =>
      prev.map((c) => (c.status === 'pending' ? { ...c, status: 'accepted' as const } : c)),
    );
  }, []);

  const pendingCount = changes.filter((c) => c.status === 'pending').length;

  return { changes, activeIndex, setActive, accept, reject, acceptAll, setChanges, pendingCount };
}
