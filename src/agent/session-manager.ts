/**
 * Session Manager
 *
 * In-memory session manager that stores and manages AgentLoop instances.
 * Provides a lazy singleton for API route integration.
 *
 * Each session wraps an AgentLoop + its AsyncGenerator for SSE streaming.
 * Sessions older than 1 hour are automatically purged.
 */

import {
  createAgentLoop,
  type AgentLoop,
  type AgentConfig,
} from '@/agent/agent-loop';
import { AgentStateMachine } from '@/agent/state-machine';
import { ToolRegistry } from '@/tools/tool-registry';
import { ContextMiddleware } from '@/agent/middlewares/context-middleware';
import { PlanningMiddleware } from '@/agent/middlewares/planning-middleware';
import { GuardMiddleware } from '@/agent/middlewares/guard-middleware';
import { ApprovalMiddleware } from '@/agent/middlewares/approval-middleware';
import { ApprovalEngine } from '@/hitl/approval-engine';
import { PathGuard } from '@/hitl/path-guard';
import { FileIndexer } from '@/context/file-indexer';
import { SearchEngine } from '@/context/search-engine';
import { loadApiKey } from '@/server/env-loader';
import { spawnRipgrep } from '@/server/ripgrep';
import type { StreamEventPayload } from '@/agent/stream-events';

// ─── Public interfaces ────────────────────────────────────────────

export interface SessionManagerDeps {
  searchEngine: SearchEngine;
  fileIndexer: FileIndexer;
  workspaceRoot: string;
}

export interface SessionEntry {
  taskId: string;
  agent: AgentLoop;
  generator: AsyncGenerator<StreamEventPayload>;
  createdAt: number;
}

// ─── SessionManager ───────────────────────────────────────────────

export class SessionManager {
  private sessions: Map<string, SessionEntry>;
  private deps: SessionManagerDeps;
  private purgeTimer: ReturnType<typeof setInterval> | null = null;
  private static readonly SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour
  private static readonly PURGE_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

  constructor(deps: SessionManagerDeps) {
    this.sessions = new Map();
    this.deps = deps;
    this.startPurgeTimer();
  }

  // ─── Public API ──────────────────────────────────────────────

  /**
   * Create a new agent session, wire up all dependencies, start the
   * agent loop, and return a taskId + AsyncGenerator for SSE streaming.
   */
  createSession(input: string): {
    taskId: string;
    generator: AsyncGenerator<StreamEventPayload>;
  } {
    const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const { searchEngine, fileIndexer, workspaceRoot } = this.deps;

    // Build dependencies matching the patterns from
    // tests/unit/agent/agent-loop.test.ts (lines 38-76)
    const stateMachine = new AgentStateMachine();
    const toolRegistry = new ToolRegistry({
      searchEngine,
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

    const config: AgentConfig = {
      taskId,
      workspaceRoot,
      toolRegistry,
      stateMachine,
      contextMW,
      planningMW,
      guardMW,
      approvalMW,
      apiKey: loadApiKey(),
      model: 'deepseek-chat',
    };

    const agent = createAgentLoop(config);
    const generator = agent.run(input);

    const entry: SessionEntry = {
      taskId,
      agent,
      generator,
      createdAt: Date.now(),
    };

    this.sessions.set(taskId, entry);
    return { taskId, generator };
  }

  /** Get a session by taskId. */
  getSession(taskId: string): SessionEntry | undefined {
    return this.sessions.get(taskId);
  }

  /**
   * Approve a plan for a given session.
   *
   * For MVP, plan auto-approval is handled in AgentLoop.
   * This is the hook for future manual approval flow.
   * For now, it just resumes the agent if paused.
   */
  approvePlan(
    taskId: string,
    _decision: 'approved' | 'rejected' | 'modified',
  ): boolean {
    const entry = this.sessions.get(taskId);
    if (!entry) {
      return false;
    }
    entry.agent.resume();
    return true;
  }

  /**
   * Approve a diff change for a given session.
   *
   * For MVP, diff approval is handled automatically by the agent loop.
   * This hook exists for future manual file-write approval flow.
   */
  approveDiff(
    taskId: string,
    _changeId: string,
    decision: 'accepted' | 'rejected',
    _applyToAll?: boolean,
  ): boolean {
    const entry = this.sessions.get(taskId);
    if (!entry) {
      return false;
    }
    if (decision === 'accepted') {
      entry.agent.resume();
    }
    return true;
  }

  /** Remove a session and clean up resources. */
  removeSession(taskId: string): void {
    this.sessions.delete(taskId);
  }

  /** Get all active task IDs. */
  get activeTaskIds(): string[] {
    return Array.from(this.sessions.keys());
  }

  /**
   * Find a taskId from a planId.
   * Plan IDs use the format `{taskId}-plan`.
   */
  findTaskIdByPlanId(planId: string): string | undefined {
    const taskId = planId.replace(/-plan$/, '');
    return this.sessions.has(taskId) ? taskId : undefined;
  }

  /**
   * Find the taskId associated with a changeId.
   * Change IDs start with the taskId followed by a separator.
   */
  findTaskIdByChangeId(changeId: string): string | undefined {
    for (const taskId of this.sessions.keys()) {
      if (changeId.startsWith(taskId + '-')) {
        return taskId;
      }
    }
    return undefined;
  }

  /**
   * Destroy the session manager, clearing all sessions and timers.
   */
  destroy(): void {
    if (this.purgeTimer !== null) {
      clearInterval(this.purgeTimer);
      this.purgeTimer = null;
    }
    this.sessions.clear();
  }

  // ─── Private helpers ─────────────────────────────────────────

  private startPurgeTimer(): void {
    this.purgeTimer = setInterval(() => {
      this.purgeExpired();
    }, SessionManager.PURGE_INTERVAL_MS);
  }

  /** Remove sessions older than TTL. */
  private purgeExpired(): void {
    const now = Date.now();
    for (const [taskId, entry] of this.sessions) {
      if (now - entry.createdAt > SessionManager.SESSION_TTL_MS) {
        this.sessions.delete(taskId);
      }
    }
  }
}

// ─── Module-level lazy singleton ───────────────────────────────────

let instance: SessionManager | null = null;

/**
 * Get or create the singleton SessionManager.
 * Lazily initialized — safe to call at import time since it does not
 * touch env vars until createSession() is called.
 */
export function getSessionManager(): SessionManager {
  if (instance === null) {
    instance = new SessionManager({
      searchEngine: new SearchEngine(spawnRipgrep),
      fileIndexer: new FileIndexer(),
      workspaceRoot: process.cwd(),
    });
  }
  return instance;
}

/**
 * Reset the singleton. Useful for testing.
 * Destroys the current instance before clearing it.
 */
export function resetSessionManager(): void {
  if (instance !== null) {
    instance.destroy();
    instance = null;
  }
}
