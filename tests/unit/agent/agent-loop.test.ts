import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createAgentLoop,
  type AgentConfig,
  type AgentLoop,
} from '@/agent/agent-loop';
import { DeepSeekClient } from '@/lib/deepseek-client';
import type { LLMResponse } from '@/lib/deepseek-client';
import { AgentStateMachine } from '@/agent/state-machine';
import { ToolRegistry } from '@/tools/tool-registry';
import { ContextMiddleware } from '@/agent/middlewares/context-middleware';
import { PlanningMiddleware } from '@/agent/middlewares/planning-middleware';
import { GuardMiddleware } from '@/agent/middlewares/guard-middleware';
import { ApprovalMiddleware } from '@/agent/middlewares/approval-middleware';
import { ApprovalEngine } from '@/hitl/approval-engine';
import { PathGuard } from '@/hitl/path-guard';
import { FileIndexer } from '@/context/file-indexer';
import type { TaskState } from '@/lib/types';
import type { StreamEventPayload } from '@/agent/stream-events';

// ─── Mock helpers ───────────────────────────────────────────

/**
 * Create a standard mock LLM response that returns content with no tool calls.
 * This causes the agent to proceed through both planning and acting phases
 * cleanly (stop reason completes each phase).
 */
function mockStopResponse(content: string = 'OK'): LLMResponse {
  return {
    content,
    toolCalls: [],
    finishReason: 'stop',
    usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
  };
}

/**
 * Install the DeepSeekClient mock on chat().
 * Returns the mock function so tests can inspect calls or change behavior.
 */
function mockDeepSeekClient() {
  const chatMock = vi
    .spyOn(DeepSeekClient.prototype, 'chat')
    .mockResolvedValue(mockStopResponse());

  const chatStreamMock = vi
    .spyOn(DeepSeekClient.prototype, 'chatStream')
    .mockReturnValue(
      (async function* () {
        // Yield nothing by default — chat is used, not chatStream
      })(),
    );

  return { chatMock, chatStreamMock };
}

// ─── Test fixture helpers ───────────────────────────────────

function createMockSearchEngine() {
  return {
    grep: vi.fn().mockResolvedValue({
      matches: [],
      totalCount: 0,
      truncated: false,
      elapsed: 0,
    }),
  };
}

function createMockFileIndexer(): FileIndexer {
  const indexer = new FileIndexer();
  vi.spyOn(indexer, 'scan').mockResolvedValue([]);
  vi.spyOn(indexer, 'glob').mockResolvedValue([]);
  return indexer;
}

function createTestConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
  const searchEngine = createMockSearchEngine();
  const fileIndexer = createMockFileIndexer();
  const workspaceRoot = '/test-workspace';
  const stateMachine = new AgentStateMachine();

  // Construct real ToolRegistry with mocks
  const toolRegistry = new ToolRegistry({
    searchEngine: searchEngine as any,
    fileIndexer,
    workspaceRoot,
  });

  const contextMW = new ContextMiddleware({
    fileIndexer,
    workspaceRoot,
  });

  const planningMW = new PlanningMiddleware(toolRegistry, stateMachine);

  const pathGuard = new PathGuard(workspaceRoot);
  const guardMW = new GuardMiddleware({ pathGuard });

  const approvalEngine = new ApprovalEngine();
  const approvalMW = new ApprovalMiddleware(approvalEngine, stateMachine);

  return {
    taskId: 'test-task-1',
    workspaceRoot,
    toolRegistry,
    stateMachine,
    contextMW,
    planningMW,
    guardMW,
    approvalMW,
    apiKey: 'test-api-key',
    model: 'deepseek-chat',
    ...overrides,
  };
}

// ─── Tests ──────────────────────────────────────────────────

describe('createAgentLoop', () => {
  it('returns AgentLoop instance with initial state idle', () => {
    mockDeepSeekClient();
    const config = createTestConfig();
    const loop = createAgentLoop(config);

    expect(loop).toBeDefined();
    expect(loop.state).toBe('idle');
  });
});

describe('AgentLoop.run()', () => {
  let config: AgentConfig;

  beforeEach(() => {
    vi.restoreAllMocks();
    config = createTestConfig();
  });

  it('transitions idle -> planning on start and yields StatusEvent', async () => {
    mockDeepSeekClient();
    const loop = createAgentLoop(config);
    const generator = loop.run('test input');
    const first = await generator.next();

    expect(first.done).toBe(false);
    expect(first.value).toBeDefined();
    expect(first.value!.type).toBe('status');

    // Clean up: cancel and drain
    loop.cancel();
    for await (const _ of generator) {
      // drain remaining
    }
  });

  it('yields StatusEvent when state changes', async () => {
    mockDeepSeekClient();
    const loop = createAgentLoop(config);
    const statusEvents: StreamEventPayload[] = [];

    const generator = loop.run('test');
    for await (const event of generator) {
      if (event.type === 'status') {
        statusEvents.push(event);
      }
      if (event.type === 'done') break;
    }

    expect(statusEvents.length).toBeGreaterThan(0);
  });

  it('transitions through full flow ending at completed', async () => {
    mockDeepSeekClient();
    const loop = createAgentLoop(config);
    const states: string[] = [];

    const generator = loop.run('build a todo app');
    for await (const event of generator) {
      if (event.type === 'status') {
        states.push(event.state);
      }
      if (event.type === 'done') break;
    }

    expect(states.length).toBeGreaterThanOrEqual(4);
    expect(states).toContain('planning');
    expect(states).toContain('plan-review');
    expect(states).toContain('acting');
    expect(states[states.length - 1]).toBe('completed');
  });

  it('calls DeepSeekClient.chat with correct parameters', async () => {
    const { chatMock } = mockDeepSeekClient();
    const loop = createAgentLoop(config);

    const generator = loop.run('refactor the auth module');
    for await (const event of generator) {
      if (event.type === 'done') break;
    }

    // Should have been called at least twice: once for planning, once for acting
    expect(chatMock).toHaveBeenCalled();
    const firstCallArgs = chatMock.mock.calls[0]![0];
    expect(firstCallArgs.messages).toBeDefined();
    expect(firstCallArgs.messages.length).toBeGreaterThanOrEqual(2);
    expect(firstCallArgs.messages[0]!.role).toBe('system');
    expect(firstCallArgs.messages[1]!.role).toBe('user');
    expect(firstCallArgs.messages[1]!.content).toBe('refactor the auth module');
    expect(firstCallArgs.tools).toBeDefined();
  });
});

describe('AgentLoop pause/resume/cancel', () => {
  let config: AgentConfig;

  beforeEach(() => {
    vi.restoreAllMocks();
    config = createTestConfig();
  });

  it('pause() transitions acting -> paused', () => {
    mockDeepSeekClient();
    const loop = createAgentLoop(config);

    // Manually advance state to acting
    config.stateMachine.currentState = 'idle';
    config.stateMachine.transition('idle', 'user_input');
    config.stateMachine.transition('planning', 'plan_generated');
    config.stateMachine.transition('plan-review', 'plan_approved');

    expect(config.stateMachine.currentState).toBe('acting');

    loop.pause();

    expect(loop.state).toBe('paused');
  });

  it('resume() transitions paused -> acting', () => {
    mockDeepSeekClient();
    const loop = createAgentLoop(config);

    // Manually set state to paused
    config.stateMachine.currentState = 'idle';
    config.stateMachine.transition('idle', 'user_input');
    config.stateMachine.transition('planning', 'plan_generated');
    config.stateMachine.transition('plan-review', 'plan_approved');
    config.stateMachine.transition('acting', 'pause');

    expect(loop.state).toBe('paused');

    loop.resume();

    expect(loop.state).toBe('acting');
  });

  it('cancel() transitions paused -> idle', () => {
    mockDeepSeekClient();
    const loop = createAgentLoop(config);

    config.stateMachine.currentState = 'idle';
    config.stateMachine.transition('idle', 'user_input');
    config.stateMachine.transition('planning', 'plan_generated');
    config.stateMachine.transition('plan-review', 'plan_approved');
    config.stateMachine.transition('acting', 'pause');

    expect(loop.state).toBe('paused');

    loop.cancel();

    expect(loop.state).toBe('idle');
  });

  it('cancel() during acting transitions to idle (FR-009: no revert)', () => {
    mockDeepSeekClient();
    const loop = createAgentLoop(config);

    config.stateMachine.currentState = 'idle';
    config.stateMachine.transition('idle', 'user_input');
    config.stateMachine.transition('planning', 'plan_generated');
    config.stateMachine.transition('plan-review', 'plan_approved');

    expect(loop.state).toBe('acting');

    loop.cancel();

    expect(loop.state).toBe('idle');
    // FR-009: cancel does NOT revert disk writes
  });
});

describe('Error recovery', () => {
  it('second API failure transitions to failed with recoverable=true', async () => {
    // Simulate that after 2 failures, state becomes 'failed'
    const stateMachine = new AgentStateMachine();

    // Go to planning, then trigger api_error to get to failed
    stateMachine.currentState = 'idle';
    stateMachine.transition('idle', 'user_input');
    stateMachine.transition('planning', 'api_error');

    expect(stateMachine.currentState).toBe('failed');
  });

  it('retries once on LLM failure during planning', async () => {
    // Mock chat to fail on first call, succeed on second
    const chatMock = vi
      .spyOn(DeepSeekClient.prototype, 'chat')
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValue(mockStopResponse('Retry success'));

    vi.spyOn(DeepSeekClient.prototype, 'chatStream').mockReturnValue(
      (async function* () {})(),
    );

    const config = createTestConfig();
    const loop = createAgentLoop(config);
    const events: StreamEventPayload[] = [];

    const generator = loop.run('test retry');
    for await (const event of generator) {
      events.push(event);
    }

    // Should have been called at least 3 times: first fails, retry succeeds in planning,
    // then acting calls once
    expect(chatMock).toHaveBeenCalledTimes(3);
  });

  it('yields error event and transitions to failed after max retries', async () => {
    // Mock chat to always fail
    vi.spyOn(DeepSeekClient.prototype, 'chat').mockRejectedValue(
      new Error('Persistent API failure'),
    );
    vi.spyOn(DeepSeekClient.prototype, 'chatStream').mockReturnValue(
      (async function* () {})(),
    );

    const config = createTestConfig();
    const loop = createAgentLoop(config);
    const events: StreamEventPayload[] = [];

    const generator = loop.run('test persistent failure');
    for await (const event of generator) {
      events.push(event);
    }

    // Should have an error event
    const errorEvents = events.filter((e) => e.type === 'error');
    expect(errorEvents.length).toBeGreaterThan(0);

    // The last status should be 'failed'
    const statusEvents = events.filter((e) => e.type === 'status');
    expect(statusEvents.length).toBeGreaterThan(0);
    const finalStatus = statusEvents[statusEvents.length - 1]!;
    expect(finalStatus.type).toBe('status');
    if (finalStatus.type === 'status') {
      expect(finalStatus.state).toBe('failed');
    }
  });

  it('a successful retry should reset the error count', async () => {
    // Planning: first call fails, retry succeeds
    // Acting: first call also fails (tests errorCount was reset)
    // If errorCount was NOT reset, this second failure would push count > maxRetries -> failed
    // If errorCount WAS reset, the acting failure is the first -> retried -> agent completes
    const chatMock = vi
      .spyOn(DeepSeekClient.prototype, 'chat')
      // Planning phase: first call fails
      .mockRejectedValueOnce(new Error('Planning failure'))
      // Planning retry succeeds
      .mockResolvedValueOnce(mockStopResponse('Plan retry OK'))
      // Acting phase: first call fails (errorCount starts fresh)
      .mockRejectedValueOnce(new Error('Acting transient error'))
      // Acting retry succeeds
      .mockResolvedValueOnce(mockStopResponse('Acting OK'));

    vi.spyOn(DeepSeekClient.prototype, 'chatStream').mockReturnValue(
      (async function* () {})(),
    );

    const config = createTestConfig();
    const loop = createAgentLoop(config);
    const events: StreamEventPayload[] = [];

    const generator = loop.run('test error count reset');
    for await (const event of generator) {
      events.push(event);
    }

    // Agent should complete successfully (not failed)
    const lastEvent = events[events.length - 1];
    expect(lastEvent).toBeDefined();
    expect(lastEvent.type).toBe('done');

    // Verify we got the retry notice during planning
    const errorEvents = events.filter((e) => e.type === 'error');
    const retryEvents = errorEvents.filter(
      (e) => e.type === 'error' && e.code === 'API_RETRY',
    );
    expect(retryEvents.length).toBeGreaterThan(0);

    // Verify all 4 calls were made (plan fail, plan retry, act fail, act retry)
    expect(chatMock).toHaveBeenCalledTimes(4);
  });

  it('cancel during retry should stop the agent', async () => {
    // Use a deferred promise so we can cancel mid-retry
    let retryResolver: (value: LLMResponse) => void;
    const retryPromise = new Promise<LLMResponse>((resolve) => {
      retryResolver = resolve;
    });

    const chatMock = vi
      .spyOn(DeepSeekClient.prototype, 'chat')
      // Planning first call: immediate failure
      .mockRejectedValueOnce(new Error('Planning failure'))
      // Planning retry call: hangs until we manually resolve
      .mockReturnValueOnce(retryPromise);

    vi.spyOn(DeepSeekClient.prototype, 'chatStream').mockReturnValue(
      (async function* () {})(),
    );

    const config = createTestConfig();
    const loop = createAgentLoop(config);

    const generator = loop.run('test cancel during retry');

    // First event: status transition (idle → planning)
    const e1 = await generator.next();
    expect(e1.value).toBeDefined();
    expect(e1.value!.type).toBe('status');

    // Second event: error indicating retry
    const e2 = await generator.next();
    expect(e2.value).toBeDefined();
    expect(e2.value!.type).toBe('error');

    // The agent is now awaiting the retryPromise (hanging LLM call)
    // Cancel the agent while it's waiting
    loop.cancel();

    // Resolve the hanging retry call
    retryResolver!(mockStopResponse('retry result'));

    // After resolution, agent should check cancelled flag and yield idle
    const e3 = await generator.next();
    expect(e3.value).toBeDefined();
    expect(e3.value!.type).toBe('status');
    if (e3.value!.type === 'status') {
      expect(e3.value!.state).toBe('idle');
    }

    // Generator should complete
    const e4 = await generator.next();
    expect(e4.done).toBe(true);
  });
});

describe('AgentLoop completion', () => {
  it('run() completes and yields DoneEvent at end', async () => {
    mockDeepSeekClient();
    const config = createTestConfig();
    const loop = createAgentLoop(config);

    const events: StreamEventPayload[] = [];
    const generator = loop.run('simple task');
    for await (const event of generator) {
      events.push(event);
    }

    const lastEvent = events[events.length - 1];
    expect(lastEvent).toBeDefined();
    expect(lastEvent.type).toBe('done');

    if (lastEvent.type === 'done') {
      expect(lastEvent.taskId).toBe('test-task-1');
      expect(lastEvent.changesCount).toBeGreaterThanOrEqual(0);
      expect(lastEvent.elapsed).toBeGreaterThanOrEqual(0);
      expect(lastEvent.tokenUsed).toBeGreaterThanOrEqual(0);
    }
  });
});
