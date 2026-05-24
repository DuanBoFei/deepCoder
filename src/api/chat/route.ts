import { getSessionManager } from '@/agent/session-manager';
import { ConfigError } from '@/lib/errors';

export interface ChatRequest {
  input: string;
}

export async function POST(request: Request): Promise<Response> {
  let body: ChatRequest;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON body' },
      { status: 400 },
    );
  }

  const { input } = body;

  if (typeof input !== 'string') {
    return Response.json(
      { error: 'input must be a string' },
      { status: 400 },
    );
  }

  if (input.length < 1) {
    return Response.json(
      { error: 'input must be at least 1 character' },
      { status: 400 },
    );
  }

  if (input.length > 2000) {
    return Response.json(
      { error: 'input must not exceed 2000 characters' },
      { status: 400 },
    );
  }

  // Get session manager singleton (lazy init, no API key needed yet)
  let sessionManager;
  try {
    sessionManager = getSessionManager();
  } catch {
    return Response.json(
      { error: 'Failed to initialize session manager' },
      { status: 500 },
    );
  }

  // Create agent session (loads API key — may throw ConfigError)
  let taskId: string;
  let generator: AsyncGenerator<import('@/agent/stream-events').StreamEventPayload>;
  try {
    const session = sessionManager.createSession(input);
    taskId = session.taskId;
    generator = session.generator;
  } catch (e) {
    if (e instanceof ConfigError) {
      return Response.json({ error: e.message }, { status: 500 });
    }
    return Response.json(
      { error: 'Failed to create agent session' },
      { status: 500 },
    );
  }

  // Build SSE stream from the agent generator
  const encoder = new TextEncoder();
  let heartbeatTimer: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream({
    async start(controller) {
      heartbeatTimer = setInterval(() => {
        try {
          controller.enqueue(
            encoder.encode(
              `event: heartbeat\ndata: ${JSON.stringify({ type: 'heartbeat', timestamp: Date.now() })}\n\n`,
            ),
          );
        } catch {
          // Stream already closed — clear the timer
          if (heartbeatTimer !== undefined) {
            clearInterval(heartbeatTimer);
          }
        }
      }, 10000);

      try {
        for await (const event of generator) {
          controller.enqueue(
            encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`),
          );
        }
      } catch (e) {
        const errorEvent = {
          type: 'error',
          code: 'STREAM_ERROR',
          message: e instanceof Error ? e.message : 'Unknown error',
          recoverable: false,
        };
        try {
          controller.enqueue(
            encoder.encode(`event: error\ndata: ${JSON.stringify(errorEvent)}\n\n`),
          );
        } catch {
          // Stream already closed
        }
      } finally {
        if (heartbeatTimer !== undefined) {
          clearInterval(heartbeatTimer);
        }
        sessionManager.removeSession(taskId);
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      }
    },
    cancel() {
      // Client disconnected — cancel the agent to stop processing
      if (heartbeatTimer !== undefined) {
        clearInterval(heartbeatTimer);
      }
      const entry = sessionManager.getSession(taskId);
      if (entry) {
        entry.agent.cancel();
      }
      sessionManager.removeSession(taskId);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
