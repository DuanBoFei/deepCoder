import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock session-manager before the route module is imported
vi.mock('@/agent/session-manager', () => ({
  getSessionManager: vi.fn(),
  resetSessionManager: vi.fn(),
}));

import { POST } from '@/api/chat/route';
import { getSessionManager } from '@/agent/session-manager';
import type { StreamEventPayload } from '@/agent/stream-events';

function makeRequest(body: unknown): Request {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** Create a simple async generator that yields the given events then completes. */
async function* createMockGenerator(
  events: StreamEventPayload[],
): AsyncGenerator<StreamEventPayload> {
  for (const event of events) {
    yield event;
  }
}

/** Read all events from an SSE response body. */
async function streamToEvents(res: Response): Promise<string[]> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  const result: string[] = [];
  let done = false;
  while (!done) {
    const { value, done: readerDone } = await reader.read();
    if (value) {
      result.push(decoder.decode(value, { stream: true }));
    }
    done = readerDone;
  }
  // Flush any remaining decoded data
  result.push(decoder.decode());
  return result.filter(Boolean);
}

// ─── Tests ──────────────────────────────────────────────────────

describe('POST /api/chat', () => {
  // ── Validation tests (no session manager calls) ──────────────

  it('returns 400 for empty input', async () => {
    const res = await POST(makeRequest({ input: '' }));
    expect(res.status).toBe(400);
  });

  it('returns 400 for input too long', async () => {
    const res = await POST(makeRequest({ input: 'x'.repeat(2001) }));
    expect(res.status).toBe(400);
  });

  it('returns 400 for missing input field', async () => {
    const res = await POST(makeRequest({ notInput: 'hello' }));
    expect(res.status).toBe(400);
  });

  it('returns 400 for non-string input', async () => {
    const res = await POST(makeRequest({ input: 123 }));
    expect(res.status).toBe(400);
  });

  // ── Session-manager integration tests ────────────────────────

  describe('with session manager', () => {
    const mockCreateSession = vi.fn();
    const mockGetSession = vi.fn();
    const mockRemoveSession = vi.fn();

    beforeEach(() => {
      vi.clearAllMocks();
      vi.mocked(getSessionManager).mockReturnValue({
        createSession: mockCreateSession,
        getSession: mockGetSession,
        removeSession: mockRemoveSession,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);
    });

    it('returns SSE content-type for valid input', async () => {
      mockCreateSession.mockReturnValue({
        taskId: 'task-mock-1',
        generator: createMockGenerator([
          {
            type: 'status',
            state: 'planning',
            timestamp: Date.now(),
          },
          {
            type: 'done',
            taskId: 'task-mock-1',
            tokenUsed: 100,
            elapsed: 1,
            changesCount: 1,
          },
        ]),
      });

      const res = await POST(makeRequest({ input: 'build a todo app' }));
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toContain('text/event-stream');
    });

    it('returns 200 for valid input with min length', async () => {
      mockCreateSession.mockReturnValue({
        taskId: 'task-mock-min',
        generator: createMockGenerator([
          {
            type: 'done',
            taskId: 'task-mock-min',
            tokenUsed: 0,
            elapsed: 0,
            changesCount: 0,
          },
        ]),
      });

      const res = await POST(makeRequest({ input: 'x' }));
      expect(res.status).toBe(200);
    });

    it('returns 200 for valid input with max length', async () => {
      mockCreateSession.mockReturnValue({
        taskId: 'task-mock-max',
        generator: createMockGenerator([
          {
            type: 'done',
            taskId: 'task-mock-max',
            tokenUsed: 0,
            elapsed: 0,
            changesCount: 0,
          },
        ]),
      });

      const res = await POST(makeRequest({ input: 'x'.repeat(2000) }));
      expect(res.status).toBe(200);
    });

    it('streams SSE events in correct format', async () => {
      mockCreateSession.mockReturnValue({
        taskId: 'task-stream-1',
        generator: createMockGenerator([
          {
            type: 'status',
            state: 'planning',
            timestamp: 1234567890,
          },
          {
            type: 'plan',
            plan: {
              id: 'task-stream-1-plan',
              title: 'Test Plan',
              steps: [],
              affectedFiles: [],
              rawMarkdown: '',
            },
          },
          {
            type: 'done',
            taskId: 'task-stream-1',
            tokenUsed: 1500,
            elapsed: 5,
            changesCount: 3,
          },
        ]),
      });

      const res = await POST(makeRequest({ input: 'stream test' }));
      const chunks = await streamToEvents(res);

      // Each chunk should be `event: TYPE\ndata: JSON\n\n`
      expect(chunks.length).toBeGreaterThanOrEqual(3);

      // Verify the first chunk is a status event
      expect(chunks[0]).toContain('event: status');
      expect(chunks[0]).toContain('planning');

      // Verify the plan event
      const planChunk = chunks.find((c) => c.startsWith('event: plan'));
      expect(planChunk).toBeDefined();
      expect(planChunk).toContain('Test Plan');

      // Verify the done event
      const doneChunk = chunks.find((c) => c.startsWith('event: done'));
      expect(doneChunk).toBeDefined();
      expect(doneChunk).toContain('task-stream-1');
    });

    it('removes session after stream completes', async () => {
      mockCreateSession.mockReturnValue({
        taskId: 'task-cleanup-1',
        generator: createMockGenerator([
          {
            type: 'done',
            taskId: 'task-cleanup-1',
            tokenUsed: 0,
            elapsed: 0,
            changesCount: 0,
          },
        ]),
      });

      const res = await POST(makeRequest({ input: 'cleanup test' }));
      // Drain the stream to trigger cleanup
      await streamToEvents(res);

      expect(mockRemoveSession).toHaveBeenCalledWith('task-cleanup-1');
    });

    it('streams error event when generator throws', async () => {
      async function* throwingGenerator(): AsyncGenerator<StreamEventPayload> {
        yield {
          type: 'status',
          state: 'planning',
          timestamp: Date.now(),
        };
        throw new Error('Simulated agent failure');
      }

      mockCreateSession.mockReturnValue({
        taskId: 'task-error-1',
        generator: throwingGenerator(),
      });

      const res = await POST(makeRequest({ input: 'error test' }));
      const chunks = await streamToEvents(res);

      // Should have a status event and an error event
      const errorChunk = chunks.find((c) => c.startsWith('event: error'));
      expect(errorChunk).toBeDefined();
      expect(errorChunk).toContain('STREAM_ERROR');
      expect(errorChunk).toContain('Simulated agent failure');
    });
  });
});
