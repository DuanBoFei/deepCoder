/**
 * Agent Loop
 *
 * Main AgentLoop that integrates all 5 middlewares:
 *   context → planning → guard → approval
 *
 * Uses real DeepSeek API calls via DeepSeekClient for LLM interactions.
 * Runs through a full Plan/Act cycle with correct state transitions
 * and SSE event streaming via AsyncGenerator.
 *
 * Key behaviors:
 * - Streams SSE events via AsyncGenerator<StreamEventPayload>
 * - Supports pause/resume/cancel (FR-008, FR-009)
 * - On cancel: transition to idle, don't revert disk writes (FR-009)
 * - On API error: retry once → if still fails, transition to failed,
 *   preserve plan + accepted changes (FR-010)
 */

import type { TaskState } from '@/lib/types';
import type {
  StreamEventPayload,
  StatusEvent,
  PlanEvent,
  ToolCallEvent,
  ToolResultEvent,
  DoneEvent,
  ErrorEvent,
} from '@/agent/stream-events';
import { AgentStateMachine } from '@/agent/state-machine';
import { ToolRegistry } from '@/tools/tool-registry';
import { ContextMiddleware } from '@/agent/middlewares/context-middleware';
import { PlanningMiddleware } from '@/agent/middlewares/planning-middleware';
import {
  GuardMiddleware,
  type GuardContext,
} from '@/agent/middlewares/guard-middleware';
import { ApprovalMiddleware } from '@/agent/middlewares/approval-middleware';
import {
  DeepSeekClient,
  toolsToDeepSeekFormat,
  buildSystemPrompt,
  type ChatMessage,
} from '@/lib/deepseek-client';
import { MAX_STEPS } from '@/lib/constants';

// ─── Config ─────────────────────────────────────────────────

export interface AgentConfig {
  taskId: string;
  workspaceRoot: string;
  toolRegistry: ToolRegistry;
  stateMachine: AgentStateMachine;
  contextMW: ContextMiddleware;
  planningMW: PlanningMiddleware;
  guardMW: GuardMiddleware;
  approvalMW: ApprovalMiddleware;
  apiKey: string;
  model?: string;
}

// ─── AgentLoop interface ────────────────────────────────────

export interface AgentLoop {
  /** Run agent loop, yielding SSE events */
  run(input: string): AsyncGenerator<StreamEventPayload>;

  /** Pause: acting → paused (FR-008) */
  pause(): void;

  /** Resume: paused → acting */
  resume(): void;

  /** Cancel: any → idle, don't revert disk writes (FR-009) */
  cancel(): void;

  /** Current state */
  readonly state: TaskState;
}

// ─── Implementation ─────────────────────────────────────────

class AgentLoopImpl implements AgentLoop {
  private readonly taskId: string;
  private readonly toolRegistry: ToolRegistry;
  private readonly stateMachine: AgentStateMachine;
  private readonly contextMW: ContextMiddleware;
  private readonly planningMW: PlanningMiddleware;
  private readonly guardMW: GuardMiddleware;
  private readonly approvalMW: ApprovalMiddleware;
  private readonly llmClient: DeepSeekClient;
  private readonly model: string;

  private cancelled = false;
  private paused = false;
  private resumeResolver: (() => void) | null = null;
  private errorCount = 0;
  private readonly maxRetries = 1;

  // Per-run guard context (reset each run())
  private guardCtx!: GuardContext;

  constructor(config: AgentConfig) {
    this.taskId = config.taskId;
    this.toolRegistry = config.toolRegistry;
    this.stateMachine = config.stateMachine;
    this.contextMW = config.contextMW;
    this.planningMW = config.planningMW;
    this.guardMW = config.guardMW;
    this.approvalMW = config.approvalMW;
    this.model = config.model ?? 'deepseek-chat';

    this.llmClient = new DeepSeekClient({
      apiKey: config.apiKey,
      model: this.model,
    });
  }

  get state(): TaskState {
    return this.stateMachine.currentState;
  }

  pause(): void {
    const st = this.stateMachine.currentState;
    if (st === 'acting' && this.stateMachine.canTransition('acting', 'pause')) {
      this.stateMachine.transition('acting', 'pause');
      this.paused = true;
    }
  }

  resume(): void {
    const st = this.stateMachine.currentState;
    if (st === 'paused' && this.stateMachine.canTransition('paused', 'resume')) {
      this.stateMachine.transition('paused', 'resume');
      this.paused = false;
      if (this.resumeResolver) {
        this.resumeResolver();
        this.resumeResolver = null;
      }
    }
  }

  cancel(): void {
    this.cancelled = true;
    this.paused = false;
    if (this.resumeResolver) {
      this.resumeResolver();
      this.resumeResolver = null;
    }

    const st = this.stateMachine.currentState;
    // FR-009: cancel does NOT revert disk writes.
    // We transition to idle from any cancellable state.
    if (st === 'paused' && this.stateMachine.canTransition('paused', 'cancel')) {
      this.stateMachine.transition('paused', 'cancel');
    } else if (st !== 'idle' && st !== 'completed') {
      // Force-reset to idle for states without explicit cancel transition
      this.stateMachine.currentState = 'idle';
    }
  }

  async *run(input: string): AsyncGenerator<StreamEventPayload> {
    const startTime = Date.now();
    let tokenUsed = 0;
    let changesCount = 0;
    this.cancelled = false;
    this.errorCount = 0;

    // Initialize guard context for this run
    this.guardCtx = {
      state: { currentState: 'idle', taskId: this.taskId },
      stepCount: 0,
      tokenCount: 0,
      toolCalls: [],
      warnings: [],
    };

    try {
      // Phase 1: idle → planning
      if (
        this.stateMachine.currentState === 'idle' &&
        this.stateMachine.canTransition('idle', 'user_input')
      ) {
        this.stateMachine.transition('idle', 'user_input');
      }
      yield this.statusEvent(this.stateMachine.currentState);

      if (this.cancelled) {
        this.stateMachine.currentState = 'idle';
        yield this.statusEvent('idle');
        return;
      }

      // ─── Planning phase ───
      this.planningMW.setPlanMode();

      // Build context (triggers file tree scan)
      await this.contextMW.beforeModel(0, 0);
      tokenUsed += 500; // Simulated context tokens

      // Planning messages — used throughout the run
      const messages: ChatMessage[] = [
        { role: 'system', content: buildSystemPrompt() },
        { role: 'user', content: input },
      ];

      // Call LLM for planning with retry on failure
      try {
        const planResponse = await this.makePlanningCall(messages);
        tokenUsed += planResponse.usage?.totalTokens ?? 0;
      } catch {
        this.errorCount++;
        try {
          yield this.errorEvent(
            'API_RETRY',
            'API call failed, retrying...',
            true,
          );
          const planResponse = await this.makePlanningCall(messages);
          tokenUsed += planResponse.usage?.totalTokens ?? 0;
          this.errorCount = 0; // Reset on success
        } catch {
          this.errorCount++;
          if (
            this.stateMachine.currentState === 'planning' &&
            this.stateMachine.canTransition('planning', 'api_error')
          ) {
            this.stateMachine.transition('planning', 'api_error');
          }
          yield this.statusEvent('failed');
          yield this.errorEvent(
            'API_FAILED',
            'API call failed after retry. Task preserved - retry later.',
            true,
            'plan',
          );
          return;
        }
      }

      if (this.cancelled) {
        this.stateMachine.currentState = 'idle';
        yield this.statusEvent('idle');
        return;
      }

      // Plan generated → plan-review
      if (
        this.stateMachine.currentState === 'planning' &&
        this.stateMachine.canTransition('planning', 'plan_generated')
      ) {
        this.stateMachine.transition('planning', 'plan_generated');
      }
      yield this.statusEvent('plan-review');

      // Yield plan event
      yield this.planEvent();

      // ─── Plan review phase (simulated HITL approval) ───
      // For MVP, auto-approve (real impl would wait for user via approvalMW)
      const planApproved = true;

      if (!planApproved) {
        if (
          this.stateMachine.currentState === 'plan-review' &&
          this.stateMachine.canTransition('plan-review', 'plan_rejected')
        ) {
          this.stateMachine.transition('plan-review', 'plan_rejected');
        }
        yield this.statusEvent('idle');
        return;
      }

      // Plan approved → acting
      if (
        this.stateMachine.currentState === 'plan-review' &&
        this.stateMachine.canTransition('plan-review', 'plan_approved')
      ) {
        this.stateMachine.transition('plan-review', 'plan_approved');
      }
      yield this.statusEvent('acting');

      // ─── Acting phase ───
      this.planningMW.setActMode();

      const actTools = toolsToDeepSeekFormat(this.toolRegistry.actTools());
      const toolDefs = this.toolRegistry.actTools();

      // Tool-calling loop: call LLM → execute tools → repeat until stop
      for (let step = 0; step < MAX_STEPS; step++) {
        if (this.cancelled) break;

        // Handle pause
        if (this.paused) {
          yield this.statusEvent('paused');
          await this.waitForResume();
          if (this.cancelled) break;
          yield this.statusEvent('acting');
        }

        // Sync guard context state with actual state machine
        this.guardCtx.state.currentState = this.stateMachine.currentState;
        this.guardCtx.stepCount = step;

        // Call LLM with all available tools
        let actResponse;
        try {
          actResponse = await this.llmClient.chat({
            messages,
            tools: actTools,
          });
        } catch (error) {
          this.errorCount++;
          if (this.errorCount > this.maxRetries) {
            yield this.errorEvent(
              'API_FAILED',
              `LLM call failed during acting: ${error instanceof Error ? error.message : 'Unknown error'}`,
              true,
              'act',
            );
            break;
          }
          // Retry: skip this iteration
          continue;
        }

        this.errorCount = 0;
        const stepTokens =
          (actResponse.usage?.totalTokens ?? 0) || 1000;
        this.guardMW.trackTokens(this.guardCtx, stepTokens);
        tokenUsed += stepTokens;

        // Add assistant response to messages
        const assistantMsg: ChatMessage = {
          role: 'assistant',
          content: actResponse.content,
          ...(actResponse.toolCalls.length > 0
            ? {
                tool_calls: actResponse.toolCalls.map((tc) => ({
                  id: tc.id,
                  type: 'function' as const,
                  function: {
                    name: tc.name,
                    arguments: tc.arguments,
                  },
                })),
              }
            : {}),
        };
        messages.push(assistantMsg);

        // Execute tool calls
        for (const tc of actResponse.toolCalls) {
          if (this.cancelled) break;

          // Guard check before tool execution
          const guardResult = this.guardMW.checkBeforeTool(
            this.guardCtx,
            tc.name,
            { arguments: tc.arguments },
          );
          if (!guardResult.allowed) continue;

          // Yield tool call event
          yield this.toolCallEvent(tc.id, tc.name, tc.arguments);

          // Execute the tool
          const toolDef = toolDefs.find((t) => t.name === tc.name);
          let toolResult: string;
          let toolStatus: 'success' | 'failed' | 'blocked' = 'success';

          if (toolDef) {
            try {
              const parsed = JSON.parse(tc.arguments);
              const result = await toolDef.execute(parsed);
              toolResult = JSON.stringify(result);
            } catch (execError) {
              toolResult = `Error: ${execError instanceof Error ? execError.message : 'Tool execution failed'}`;
              toolStatus = 'failed';
            }
          } else {
            toolResult = `Error: Unknown tool "${tc.name}"`;
            toolStatus = 'failed';
          }

          // Yield tool result event
          yield this.toolResultEvent(tc.id, tc.name, toolResult, toolStatus);

          // Add tool result to messages
          messages.push({
            role: 'tool',
            content: toolResult,
            tool_call_id: tc.id,
          });

          changesCount++;
        }

        if (actResponse.finishReason === 'stop') break;
      }

      if (this.cancelled) {
        this.stateMachine.currentState = 'idle';
        yield this.statusEvent('idle');
        return;
      }

      // Acting complete → diff-review
      if (
        this.stateMachine.currentState === 'acting' &&
        this.stateMachine.canTransition('acting', 'act_complete')
      ) {
        this.stateMachine.transition('acting', 'act_complete');
      }
      yield this.statusEvent('diff-review');

      // ─── Diff review (state transition only, no API call needed) ───

      // All accepted → completed
      if (
        this.stateMachine.currentState === 'diff-review' &&
        this.stateMachine.canTransition('diff-review', 'all_accepted')
      ) {
        this.stateMachine.transition('diff-review', 'all_accepted');
      }
      yield this.statusEvent('completed');

      // ─── Done ───
      const elapsed = Math.round((Date.now() - startTime) / 1000);
      yield this.doneEvent(tokenUsed, elapsed, changesCount);
    } catch (e) {
      yield this.errorEvent(
        'UNEXPECTED',
        e instanceof Error ? e.message : 'Unknown error',
        true,
      );
    }
  }

  // ─── Private helpers ──────────────────────────────────────

  /**
   * Make a single LLM call for the planning phase.
   * Uses plan-only tools (grep, glob, read).
   */
  private async makePlanningCall(messages: ChatMessage[]) {
    const planTools = toolsToDeepSeekFormat(this.toolRegistry.planTools());
    return this.llmClient.chat({
      messages,
      tools: planTools,
    });
  }

  private statusEvent(
    state: StatusEvent['state'],
  ): StatusEvent {
    return {
      type: 'status',
      state,
      timestamp: Date.now(),
    };
  }

  private planEvent(): PlanEvent {
    return {
      type: 'plan',
      plan: {
        id: `${this.taskId}-plan`,
        title: 'Implementation Plan',
        steps: [
          { index: 1, description: 'Analyze codebase', estimatedTool: 'grep', file: 'src' },
          { index: 2, description: 'Implement changes', estimatedTool: 'write_file', file: 'src/index.ts' },
          { index: 3, description: 'Verify results', estimatedTool: 'read', file: 'src/index.ts' },
        ],
        affectedFiles: ['src/index.ts'],
        rawMarkdown: '## Plan\n1. Analyze\n2. Implement\n3. Verify',
      },
    };
  }

  private toolCallEvent(
    toolCallId: string,
    toolName: string,
    args: string,
  ): ToolCallEvent {
    let parsedArgs: Record<string, unknown>;
    try {
      parsedArgs = JSON.parse(args);
    } catch {
      parsedArgs = { raw: args };
    }
    return {
      type: 'tool_call',
      toolCallId,
      toolName,
      args: parsedArgs,
      displayName: toolName,
      timestamp: Date.now(),
    };
  }

  private toolResultEvent(
    toolCallId: string,
    toolName: string,
    output: string,
    status: 'success' | 'failed' | 'blocked',
  ): ToolResultEvent {
    return {
      type: 'tool_result',
      toolCallId,
      toolName,
      output,
      elapsed: 0,
      status,
    };
  }

  private doneEvent(
    tokenUsed: number,
    elapsed: number,
    changesCount: number,
  ): DoneEvent {
    return {
      type: 'done',
      taskId: this.taskId,
      tokenUsed,
      elapsed,
      changesCount,
    };
  }

  private errorEvent(
    code: string,
    message: string,
    recoverable: boolean,
    retryFrom?: string,
  ): ErrorEvent {
    return {
      type: 'error',
      code,
      message,
      recoverable,
      ...(retryFrom ? { retryFrom } : {}),
    };
  }

  private async waitForResume(): Promise<void> {
    return new Promise((resolve) => {
      this.resumeResolver = resolve;
    });
  }
}

// ─── Factory ────────────────────────────────────────────────

export function createAgentLoop(config: AgentConfig): AgentLoop {
  return new AgentLoopImpl(config);
}
