import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDiff } from '@/gui/hooks/use-diff';
import type { UnifiedDiff } from '@/tools/types';

function makeDiff(filePath: string): UnifiedDiff {
  return {
    filePath,
    hunks: [
      {
        oldStart: 1,
        oldLines: 1,
        newStart: 1,
        newLines: 1,
        header: '@@ -1,1 +1,1 @@',
        lines: [{ type: 'added', content: '+hello' }],
      },
    ],
    oldContent: '',
    newContent: 'hello',
    addedLines: 1,
    removedLines: 0,
  };
}

const diffs: UnifiedDiff[] = [
  makeDiff('src/a.ts'),
  makeDiff('src/b.ts'),
  makeDiff('src/c.ts'),
];

describe('useDiff', () => {
  it('initializes with empty changes and activeIndex 0', () => {
    const { result } = renderHook(() => useDiff());
    expect(result.current.changes).toEqual([]);
    expect(result.current.activeIndex).toBe(0);
    expect(result.current.pendingCount).toBe(0);
  });

  it('setChanges initializes all changes with pending status', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });

    expect(result.current.changes).toHaveLength(3);
    expect(result.current.changes[0].status).toBe('pending');
    expect(result.current.changes[0].diff).toBe(diffs[0]);
    expect(result.current.changes[1].status).toBe('pending');
    expect(result.current.changes[2].status).toBe('pending');
  });

  it('setChanges resets activeIndex to 0', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    expect(result.current.activeIndex).toBe(0);

    // Change active index, then set new changes
    act(() => {
      result.current.setActive(2);
    });
    expect(result.current.activeIndex).toBe(2);

    act(() => {
      result.current.setChanges(diffs);
    });
    expect(result.current.activeIndex).toBe(0);
  });

  it('accept sets status to accepted for correct item', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    act(() => {
      result.current.accept(1);
    });

    expect(result.current.changes[0].status).toBe('pending');
    expect(result.current.changes[1].status).toBe('accepted');
    expect(result.current.changes[2].status).toBe('pending');
  });

  it('reject sets status to rejected for correct item', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    act(() => {
      result.current.reject(1);
    });

    expect(result.current.changes[0].status).toBe('pending');
    expect(result.current.changes[1].status).toBe('rejected');
    expect(result.current.changes[2].status).toBe('pending');
  });

  it('acceptAll marks all pending items as accepted', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    act(() => {
      result.current.accept(0);
    });
    act(() => {
      result.current.reject(2);
    });
    act(() => {
      result.current.acceptAll();
    });

    // item 0 was already accepted, item 1 was pending → accepted, item 2 was already rejected
    expect(result.current.changes[0].status).toBe('accepted');
    expect(result.current.changes[1].status).toBe('accepted');
    expect(result.current.changes[2].status).toBe('rejected');
  });

  it('setActive updates active index', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    act(() => {
      result.current.setActive(2);
    });

    expect(result.current.activeIndex).toBe(2);
  });

  it('pendingCount returns count of pending items', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    expect(result.current.pendingCount).toBe(3);

    act(() => {
      result.current.accept(0);
    });
    expect(result.current.pendingCount).toBe(2);

    act(() => {
      result.current.reject(1);
    });
    expect(result.current.pendingCount).toBe(1);

    act(() => {
      result.current.accept(2);
    });
    expect(result.current.pendingCount).toBe(0);
  });

  it('accept at one index does not affect other indices', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    act(() => {
      result.current.accept(0);
    });

    expect(result.current.changes[1].status).toBe('pending');
    expect(result.current.changes[2].status).toBe('pending');
  });

  it('reject at one index does not affect other indices', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    act(() => {
      result.current.reject(0);
    });

    expect(result.current.changes[1].status).toBe('pending');
    expect(result.current.changes[2].status).toBe('pending');
  });

  it('accept maintains diff data intact', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    act(() => {
      result.current.accept(0);
    });

    expect(result.current.changes[0].diff).toEqual(diffs[0]);
    expect(result.current.changes[0].diff.filePath).toBe('src/a.ts');
  });

  it('reject maintains diff data intact', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    act(() => {
      result.current.reject(0);
    });

    expect(result.current.changes[0].diff).toEqual(diffs[0]);
  });

  it('handles empty diffs array in setChanges', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges([]);
    });

    expect(result.current.changes).toEqual([]);
    expect(result.current.activeIndex).toBe(0);
    expect(result.current.pendingCount).toBe(0);
  });

  it('acceptAll does nothing when no pending items', () => {
    const { result } = renderHook(() => useDiff());

    act(() => {
      result.current.setChanges(diffs);
    });
    // Accept all individually
    act(() => {
      result.current.accept(0);
    });
    act(() => {
      result.current.accept(1);
    });
    act(() => {
      result.current.accept(2);
    });
    expect(result.current.pendingCount).toBe(0);

    // acceptAll should be a no-op
    act(() => {
      result.current.acceptAll();
    });
    expect(result.current.changes[0].status).toBe('accepted');
    expect(result.current.changes[1].status).toBe('accepted');
    expect(result.current.changes[2].status).toBe('accepted');
  });
});
