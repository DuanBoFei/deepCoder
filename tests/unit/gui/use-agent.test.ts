import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAgent } from '@/gui/hooks/use-agent';
import { useStream } from '@/gui/hooks/use-stream';
import type { UseStreamOptions } from '@/gui/hooks/use-stream';
import type { InterruptEvent } from '@/agent/stream-events';

// ─── Mock useStream ─────────────────────────────────────────────────

vi.mock('@/gui/hooks/use-stream', () => ({
  useStream: vi.fn(),
}));

function makeInterruptEvent(
  gate: 'plan_approval' | 'file_write_approval' = 'plan_approval',
): InterruptEvent {
  return {
    type: 'interrupt',
    gate,
    requestId: 'req-1',
    payload: {
      planId: 'plan-1',
      title: 'Test Plan',
      steps: [{ index: 0, description: 'Step 1', estimatedTool: 'read' }],
      affectedFiles: ['src/a.ts'],
      rawMarkdown: '# Plan',
    },
    timeout: 30000,
  };
}

describe('useAgent', () => {
  let mockStreamSend: ReturnType<typeof vi.fn>;
  let mockStreamCancel: ReturnType<typeof vi.fn>;
  let capturedOpts: UseStreamOptions;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockStreamSend = vi.fn().mockResolvedValue(undefined);
    mockStreamCancel = vi.fn();
    capturedOpts = {};
    mockFetch = vi.fn();

    vi.mocked(useStream).mockImplementation((opts: UseStreamOptions = {}) => {
      capturedOpts = opts;
      return {
        messages: [],
        streamingContent: '',
        send: mockStreamSend,
        cancel: mockStreamCancel,
        isStreaming: false,
        error: null,
      };
    });

    vi.stubGlobal('fetch', mockFetch);
  });

  // ─── Initial state ──────────────────────────────────────────────

  it('initializes with idle state', () => {
    const { result } = renderHook(() => useAgent());

    expect(result.current.state).toBe('idle');
    expect(result.current.interrupt).toBeNull();
    expect(result.current.isStreaming).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.changesCount).toBe(0);
    expect(result.current.tokenUsed).toBe(0);
    expect(result.current.taskId).toBeNull();
    expect(result.current.messages).toEqual([]);
  });

  // ─── Send ───────────────────────────────────────────────────────

  it('send sets state to planning and calls streamSend', async () => {
    const { result } = renderHook(() => useAgent());

    await act(async () => {
      await result.current.send('build a todo app');
    });

    expect(mockStreamSend).toHaveBeenCalledWith('build a todo app');
    expect(result.current.state).toBe('planning');
    expect(result.current.interrupt).toBeNull();
  });

  it('send clears previous interrupt', async () => {
    // First trigger an interrupt
    const { result } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onInterrupt?.(makeInterruptEvent('plan_approval'));
    });

    expect(result.current.interrupt).not.toBeNull();

    // Now send a new message
    await act(async () => {
      await result.current.send('new task');
    });

    expect(result.current.interrupt).toBeNull();
    expect(result.current.state).toBe('planning');
  });

  // ─── Approve Plan ───────────────────────────────────────────────

  it('approvePlan with approved decision POSTs and updates state', async () => {
    const planInterrupt = makeInterruptEvent('plan_approval');
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ nextState: 'acting' }), { status: 200 }),
    );

    const { result } = renderHook(() => useAgent());

    // Set interrupt via stream callback
    await act(async () => {
      capturedOpts.onInterrupt?.(planInterrupt);
    });

    expect(result.current.interrupt).not.toBeNull();
    expect(result.current.interrupt!.gate).toBe('plan_approval');

    // Approve
    await act(async () => {
      await result.current.approvePlan('approved');
    });

    expect(mockFetch).toHaveBeenCalledWith('/api/approve/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: 'req-1',
        decision: 'approved',
      }),
    });
    expect(result.current.state).toBe('acting');
    expect(result.current.interrupt).toBeNull();
  });

  it('approvePlan with modified decision includes modifiedMarkdown', async () => {
    const planInterrupt = makeInterruptEvent('plan_approval');
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ nextState: 'acting' }), { status: 200 }),
    );

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onInterrupt?.(planInterrupt);
    });

    await act(async () => {
      await result.current.approvePlan('modified', '# Modified Plan\n\n- Changed step');
    });

    expect(mockFetch).toHaveBeenCalledWith('/api/approve/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: 'req-1',
        decision: 'modified',
        modifiedMarkdown: '# Modified Plan\n\n- Changed step',
      }),
    });
  });

  it('approvePlan with rejected decision POSTs with rejected', async () => {
    const planInterrupt = makeInterruptEvent('plan_approval');
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ nextState: 'idle' }), { status: 200 }),
    );

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onInterrupt?.(planInterrupt);
    });

    await act(async () => {
      await result.current.approvePlan('rejected');
    });

    expect(mockFetch).toHaveBeenCalledWith('/api/approve/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: 'req-1',
        decision: 'rejected',
      }),
    });
  });

  it('approvePlan does nothing when interrupt is null', async () => {
    const { result } = renderHook(() => useAgent());

    await act(async () => {
      await result.current.approvePlan('approved');
    });

    expect(mockFetch).not.toHaveBeenCalled();
    expect(result.current.state).toBe('idle');
  });

  it('approvePlan does nothing when interrupt gate is not plan_approval', async () => {
    const fileInterrupt = makeInterruptEvent('file_write_approval');

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onInterrupt?.(fileInterrupt);
    });

    expect(result.current.interrupt).not.toBeNull();
    expect(result.current.interrupt!.gate).toBe('file_write_approval');

    await act(async () => {
      await result.current.approvePlan('approved');
    });

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('approvePlan handles fetch error gracefully', async () => {
    const planInterrupt = makeInterruptEvent('plan_approval');
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Server error' }), { status: 500 }),
    );

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onInterrupt?.(planInterrupt);
    });

    await act(async () => {
      await result.current.approvePlan('approved');
    });

    // State should NOT change on failure
    expect(result.current.interrupt).not.toBeNull();
  });

  // ─── Approve Diff ───────────────────────────────────────────────

  it('approveDiff POSTs with changeId and decision', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ allApproved: false }), { status: 200 }),
    );

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      await result.current.approveDiff('change-1', 'accepted');
    });

    expect(mockFetch).toHaveBeenCalledWith('/api/approve/diff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ changeId: 'change-1', decision: 'accepted' }),
    });
  });

  it('approveDiff with applyToAll sends the flag', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ allApproved: true }), { status: 200 }),
    );

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      await result.current.approveDiff('change-1', 'accepted', true);
    });

    expect(mockFetch).toHaveBeenCalledWith('/api/approve/diff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ changeId: 'change-1', decision: 'accepted', applyToAll: true }),
    });
  });

  it('approveDiff with allApproved response sets state to acting', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ allApproved: true }), { status: 200 }),
    );

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      await result.current.approveDiff('change-1', 'accepted');
    });

    expect(result.current.state).toBe('acting');
  });

  it('approveDiff without allApproved does not change state', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ allApproved: false }), { status: 200 }),
    );

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      await result.current.approveDiff('change-1', 'accepted');
    });

    expect(result.current.state).toBe('idle'); // unchanged
  });

  it('approveDiff sends rejected decision', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ allApproved: false }), { status: 200 }),
    );

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      await result.current.approveDiff('change-2', 'rejected');
    });

    expect(mockFetch).toHaveBeenCalledWith('/api/approve/diff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ changeId: 'change-2', decision: 'rejected' }),
    });
  });

  // ─── Pause & Resume ─────────────────────────────────────────────

  it('pause sets state to paused and cancels stream', () => {
    const { result } = renderHook(() => useAgent());

    act(() => {
      result.current.pause();
    });

    expect(result.current.state).toBe('paused');
    expect(mockStreamCancel).toHaveBeenCalledTimes(1);
  });

  it('resume sets state to acting', () => {
    const { result } = renderHook(() => useAgent());

    act(() => {
      result.current.resume();
    });

    expect(result.current.state).toBe('acting');
  });

  it('cancel sets state to idle and cancels stream', () => {
    const { result } = renderHook(() => useAgent());

    act(() => {
      result.current.cancel();
    });

    expect(result.current.state).toBe('idle');
    expect(mockStreamCancel).toHaveBeenCalledTimes(1);
  });

  // ─── Regenerate ─────────────────────────────────────────────────

  it('regenerate with no messages does nothing', async () => {
    const { result } = renderHook(() => useAgent());

    await act(async () => {
      await result.current.regenerate();
    });

    expect(mockStreamSend).not.toHaveBeenCalled();
    expect(result.current.state).toBe('idle');
  });

  it('regenerate resends last user message and sets planning state', async () => {
    // Override mock to return messages with a user message
    vi.mocked(useStream).mockReturnValue({
      messages: [
        { id: 'user-1', role: 'user', content: 'build todo app', timestamp: Date.now() },
        { id: 'asst-1', role: 'assistant', content: 'Here is the plan', timestamp: Date.now() },
      ],
      streamingContent: '',
      send: mockStreamSend,
      cancel: mockStreamCancel,
      isStreaming: false,
      error: null,
    });

    const { result } = renderHook(() => useAgent());

    await act(async () => {
      await result.current.regenerate();
    });

    expect(result.current.state).toBe('planning');
    expect(mockStreamSend).toHaveBeenCalledWith('build todo app');
  });

  it('regenerate clears existing interrupt', async () => {
    // First establish an interrupt, then override messages for regenerate
    const { result, rerender } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onInterrupt?.(makeInterruptEvent('plan_approval'));
    });

    expect(result.current.interrupt).not.toBeNull();

    // Override mock to include messages
    vi.mocked(useStream).mockReturnValue({
      messages: [
        { id: 'user-1', role: 'user', content: 'refactor', timestamp: Date.now() },
      ],
      streamingContent: '',
      send: mockStreamSend,
      cancel: mockStreamCancel,
      isStreaming: false,
      error: null,
    });

    rerender();

    await act(async () => {
      await result.current.regenerate();
    });

    expect(result.current.interrupt).toBeNull();
    expect(mockStreamSend).toHaveBeenCalledWith('refactor');
  });

  // ─── Stream callbacks ───────────────────────────────────────────

  it('onDone callback udpates state to completed with changesCount and tokenUsed', async () => {
    const { result } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onDone?.({
        tokenUsed: 100,
        elapsed: 5,
        changesCount: 3,
      });
    });

    expect(result.current.state).toBe('completed');
    expect(result.current.changesCount).toBe(3);
    expect(result.current.tokenUsed).toBe(100);
  });

  it('onDone accumulates tokenUsed across multiple calls', async () => {
    const { result } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onDone?.({
        tokenUsed: 50,
        elapsed: 3,
        changesCount: 2,
      });
    });

    await act(async () => {
      capturedOpts.onDone?.({
        tokenUsed: 75,
        elapsed: 4,
        changesCount: 1,
      });
    });

    expect(result.current.state).toBe('completed');
    expect(result.current.changesCount).toBe(1); // last value wins (not accumulated)
    expect(result.current.tokenUsed).toBe(125); // accumulated
  });

  it('onError callback sets state to failed', async () => {
    const { result } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onError?.('Something broke');
    });

    expect(result.current.state).toBe('failed');
  });

  it('onInterrupt callback sets interrupt state', async () => {
    const planInterrupt = makeInterruptEvent('plan_approval');
    const { result } = renderHook(() => useAgent());

    await act(async () => {
      capturedOpts.onInterrupt?.(planInterrupt);
    });

    expect(result.current.interrupt).toEqual(planInterrupt);
    expect(result.current.interrupt!.gate).toBe('plan_approval');
    expect(result.current.interrupt!.requestId).toBe('req-1');
  });
});
