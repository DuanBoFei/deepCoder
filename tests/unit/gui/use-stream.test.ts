import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type {
  PlanEvent,
  InterruptEvent,
  StreamEventPayload,
} from '@/agent/stream-events';

// ─── Helpers ────────────────────────────────────────────────────────

/**
 * Creates a mock Response with an SSE stream from the given events.
 * Events are serialized as `data: <JSON>\n\n`.
 */
function createSSEResponse(events: StreamEventPayload[]): Response {
  const encoder = new TextEncoder();
  const chunks = events.map((e) =>
    encoder.encode(`data: ${JSON.stringify(e)}\n\n`),
  );

  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

function makePlanEvent(overrides?: Partial<PlanEvent['plan']>): PlanEvent {
  return {
    type: 'plan',
    plan: {
      id: 'plan-1',
      title: 'Test Plan',
      steps: [{ index: 0, description: 'Step 1', estimatedTool: 'read' }],
      affectedFiles: ['src/a.ts'],
      rawMarkdown: '# Plan\n\n- Step 1',
      ...overrides,
    },
  };
}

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

import { useStream } from '@/gui/hooks/use-stream';

describe('useStream', () => {
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // ─── Initial state ──────────────────────────────────────────────

  it('initializes with empty state', async () => {
    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    expect(result.current.messages).toEqual([]);
    expect(result.current.streamingContent).toBe('');
    expect(result.current.isStreaming).toBe(false);
    expect(result.current.error).toBeNull();
  });

  // ─── Send ───────────────────────────────────────────────────────

  it('send adds a user message', async () => {
    mockFetch.mockResolvedValueOnce(createSSEResponse([]));

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('hello world');
    });

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0].role).toBe('user');
    expect(result.current.messages[0].content).toBe('hello world');
    expect(result.current.messages[0].id).toBeTruthy();
    expect(result.current.messages[0].timestamp).toBeGreaterThan(0);
  });

  it('adds an assistant message on done event', async () => {
    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        { type: 'done', taskId: 'task-1', tokenUsed: 50, elapsed: 2, changesCount: 1 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('hello');
    });

    // 1 user + 1 assistant from done
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[1].role).toBe('assistant');
    expect(result.current.messages[1].content).toBe('');
  });

  // ─── Stream events ──────────────────────────────────────────────

  it('stream events populate streamingContent and finalize in done', async () => {
    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        { type: 'stream', token: 'Hello', index: 0 },
        { type: 'stream', token: ' world', index: 1 },
        { type: 'done', taskId: 'task-1', tokenUsed: 10, elapsed: 1, changesCount: 0 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('input');
    });

    // The assistant message should contain the accumulated content
    const assistant = result.current.messages.find((m) => m.role === 'assistant');
    expect(assistant).toBeDefined();
    expect(assistant!.content).toBe('Hello world');
    // streamingContent should be cleared after done
    expect(result.current.streamingContent).toBe('');
  });

  // ─── Plan event ─────────────────────────────────────────────────

  it('plan event adds an assistant message with plan data', async () => {
    const planEvent = makePlanEvent();
    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        planEvent,
        { type: 'done', taskId: 'task-1', tokenUsed: 10, elapsed: 1, changesCount: 0 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('build feature');
    });

    const assistant = result.current.messages.find((m) => m.role === 'assistant' && m.plan);
    expect(assistant).toBeDefined();
    expect(assistant!.plan).toEqual(planEvent.plan);
  });

  // ─── Tool call events ───────────────────────────────────────────

  it('tool_call appends to the last assistant message in a single stream', async () => {
    // plan creates an assistant message; tool_call appends to it.
    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        makePlanEvent(),
        {
          type: 'tool_call',
          toolCallId: 'tc-1',
          toolName: 'read',
          args: { filePath: 'src/a.ts' },
          displayName: 'Read src/a.ts',
          timestamp: Date.now(),
        },
        { type: 'done', taskId: 'task-1', tokenUsed: 10, elapsed: 1, changesCount: 0 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('read file');
    });

    // The plan event creates the first assistant; tool_call appends to it.
    // done may create a second assistant if currentContent is non-empty (it is not here).
    const planAssistant = result.current.messages.find((m) => m.role === 'assistant' && m.plan);
    expect(planAssistant).toBeDefined();
    expect(planAssistant!.toolCalls).toBeDefined();
    expect(planAssistant!.toolCalls).toHaveLength(1);
    expect(planAssistant!.toolCalls![0].toolCallId).toBe('tc-1');
    expect(planAssistant!.toolCalls![0].toolName).toBe('read');
    expect(planAssistant!.toolCalls![0].displayName).toBe('Read src/a.ts');
    expect(planAssistant!.toolCalls![0].status).toBe('running');
  });

  // ─── Tool result events ─────────────────────────────────────────

  it('tool_result updates matching tool call status', async () => {
    // plan → tool_call → tool_result in a single SSE stream
    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        makePlanEvent(),
        {
          type: 'tool_call',
          toolCallId: 'tc-1',
          toolName: 'read',
          args: { filePath: 'src/a.ts' },
          displayName: 'Read src/a.ts',
          timestamp: Date.now(),
        },
        {
          type: 'tool_result',
          toolCallId: 'tc-1',
          toolName: 'read',
          output: 'file content here',
          elapsed: 150,
          status: 'success',
        },
        { type: 'done', taskId: 'task-1', tokenUsed: 10, elapsed: 1, changesCount: 0 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('read file');
    });

    // The tool_call was appended to the plan assistant; tool_result updated it.
    const planAssistant = result.current.messages.find(
      (m) => m.role === 'assistant' && m.toolCalls?.some((tc) => tc.toolCallId === 'tc-1'),
    );
    expect(planAssistant).toBeDefined();
    const tc = planAssistant!.toolCalls!.find((t) => t.toolCallId === 'tc-1');
    expect(tc).toBeDefined();
    expect(tc!.status).toBe('success');
    expect(tc!.output).toBe('file content here');
    expect(tc!.elapsed).toBe(150);
  });

  it('tool_result for unknown toolCallId is ignored gracefully', async () => {
    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        { type: 'stream', token: 'hello', index: 0 },
        {
          type: 'tool_result',
          toolCallId: 'nonexistent',
          toolName: 'read',
          output: 'content',
          elapsed: 100,
          status: 'success',
        },
        { type: 'done', taskId: 'task-1', tokenUsed: 10, elapsed: 1, changesCount: 0 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('hello');
    });

    // No error, messages: [user, assistant (from done)]
    expect(result.current.messages).toHaveLength(2);
  });

  // ─── Interrupt events ───────────────────────────────────────────

  it('interrupt event calls onInterrupt callback', async () => {
    const onInterrupt = vi.fn();
    const interruptEvent = makeInterruptEvent('plan_approval');

    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        interruptEvent,
        { type: 'done', taskId: 'task-1', tokenUsed: 10, elapsed: 1, changesCount: 1 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn({ onInterrupt }));

    await act(async () => {
      await result.current.send('hello');
    });

    expect(onInterrupt).toHaveBeenCalledTimes(1);
    expect(onInterrupt).toHaveBeenCalledWith(interruptEvent);
  });

  // ─── Error events ───────────────────────────────────────────────

  it('error event sets error state and calls onError', async () => {
    const onError = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        {
          type: 'error',
          code: 'E001',
          message: 'Something went wrong',
          recoverable: false,
        },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn({ onError }));

    await act(async () => {
      await result.current.send('hello');
    });

    expect(result.current.error).toBe('Something went wrong');
    expect(onError).toHaveBeenCalledWith('Something went wrong');
  });

  // ─── Done event callbacks ───────────────────────────────────────

  it('done event calls onDone callback', async () => {
    const onDone = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        { type: 'done', taskId: 'task-1', tokenUsed: 100, elapsed: 5, changesCount: 3 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn({ onDone }));

    await act(async () => {
      await result.current.send('hello');
    });

    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({
      type: 'done',
      taskId: 'task-1',
      tokenUsed: 100,
      elapsed: 5,
      changesCount: 3,
    });
  });

  // ─── Guard conditions ───────────────────────────────────────────

  it('does nothing for empty input', async () => {
    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('');
    });

    expect(result.current.messages).toEqual([]);
    expect(result.current.isStreaming).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('does nothing for whitespace-only input', async () => {
    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('   ');
    });

    expect(result.current.messages).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('does nothing when already streaming', async () => {
    // Create a fetch that never resolves (simulate ongoing stream)
    let neverResolve: (value: Response) => void;
    const hangingPromise = new Promise<Response>((resolve) => {
      neverResolve = resolve;
    });
    mockFetch.mockReturnValueOnce(hangingPromise);

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    // Start first send
    let sendPromise: Promise<void>;
    await act(async () => {
      sendPromise = result.current.send('first');
      // Don't await it -- it will hang
    });

    // isStreaming should now be true (after the synchronous part of send)
    await vi.waitFor(() => {
      expect(result.current.isStreaming).toBe(true);
    });

    // Try sending again -- should be ignored
    await act(async () => {
      await result.current.send('second');
    });

    // Only the first send should have triggered fetch
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Cleanup: resolve the hanging promise
    const response = createSSEResponse([
      { type: 'done', taskId: 't', tokenUsed: 0, elapsed: 0, changesCount: 0 },
    ]);
    neverResolve!(response);

    // Wait for first send to finish
    await act(async () => {
      await sendPromise!;
    });
  });

  // ─── Cancel ─────────────────────────────────────────────────────

  it('cancel aborts the fetch request', async () => {
    let abortSignal: AbortSignal | undefined;
    mockFetch.mockImplementationOnce((_url: string, init?: RequestInit) => {
      abortSignal = init?.signal ?? undefined;
      // Return a promise that never resolves (simulate hanging stream)
      return new Promise<Response>(() => {});
    });

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    // Start send (don't await)
    act(() => {
      result.current.send('hello');
    });

    // Wait for fetch to be called
    await vi.waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    // Cancel
    act(() => {
      result.current.cancel();
    });

    // The fetch signal should be aborted
    expect(abortSignal).toBeDefined();
    expect(abortSignal!.aborted).toBe(true);
  });

  // ─── Fetch error handling ───────────────────────────────────────

  it('handles fetch network errors', async () => {
    const onError = vi.fn();
    mockFetch.mockRejectedValueOnce(new Error('Network failure'));

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn({ onError }));

    await act(async () => {
      await result.current.send('hello');
    });

    expect(result.current.error).toBe('Network failure');
    expect(onError).toHaveBeenCalledWith('Network failure');
    expect(result.current.isStreaming).toBe(false);
  });

  it('handles non-OK response status', async () => {
    const onError = vi.fn();
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Internal error' }), { status: 500 }),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn({ onError }));

    await act(async () => {
      await result.current.send('hello');
    });

    expect(result.current.error).toBe('Internal error');
    expect(onError).toHaveBeenCalledWith('Internal error');
  });

  it('handles response without body', async () => {
    const onError = vi.fn();
    mockFetch.mockResolvedValueOnce(new Response(null, { status: 200 }));

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn({ onError }));

    await act(async () => {
      await result.current.send('hello');
    });

    expect(result.current.error).toBe('No response body');
    expect(onError).toHaveBeenCalledWith('No response body');
  });

  // ─── Malformed events ───────────────────────────────────────────

  it('gracefully skips malformed SSE events', async () => {
    const encoder = new TextEncoder();
    // A stream with some valid and some invalid data
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: not-valid-json\n\n'));
        controller.enqueue(encoder.encode('garbage\n\n'));
        controller.enqueue(encoder.encode('\n\n'));
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: 'stream',
              token: 'ok',
              index: 0,
            })}\n\n`,
          ),
        );
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: 'done',
              taskId: 't',
              tokenUsed: 1,
              elapsed: 1,
              changesCount: 0,
            })}\n\n`,
          ),
        );
        controller.close();
      },
    });

    mockFetch.mockResolvedValueOnce(
      new Response(stream, {
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('hello');
    });

    // Should not error out; assistant message should have the valid stream content
    expect(result.current.error).toBeNull();
    const assistant = result.current.messages.find((m) => m.role === 'assistant');
    expect(assistant).toBeDefined();
    expect(assistant!.content).toBe('ok');
  });

  // ─── Heartbeat and status (no-op events) ────────────────────────

  it('heartbeat events are silently ignored', async () => {
    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        { type: 'heartbeat', timestamp: Date.now() },
        { type: 'done', taskId: 'task-1', tokenUsed: 10, elapsed: 1, changesCount: 1 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('hello');
    });

    expect(result.current.error).toBeNull();
    expect(result.current.messages).toHaveLength(2); // user + assistant
  });

  it('status events are silently ignored', async () => {
    mockFetch.mockResolvedValueOnce(
      createSSEResponse([
        { type: 'status', state: 'acting', timestamp: Date.now() },
        { type: 'done', taskId: 'task-1', tokenUsed: 10, elapsed: 1, changesCount: 1 },
      ]),
    );

    const useStreamFn = useStream;
    const { result } = renderHook(() => useStreamFn());

    await act(async () => {
      await result.current.send('hello');
    });

    expect(result.current.error).toBeNull();
    expect(result.current.messages).toHaveLength(2);
  });

  // ─── Cleanup ────────────────────────────────────────────────────

  it('cleanup on unmount aborts the fetch', async () => {
    let abortSignal: AbortSignal | undefined;
    mockFetch.mockImplementationOnce((_url: string, init?: RequestInit) => {
      abortSignal = init?.signal ?? undefined;
      return new Promise<Response>(() => {});
    });

    const useStreamFn = useStream;
    const { result, unmount } = renderHook(() => useStreamFn());

    // Start send
    act(() => {
      result.current.send('hello');
    });

    await vi.waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    // Unmount the component
    unmount();

    expect(abortSignal!.aborted).toBe(true);
  });
});
