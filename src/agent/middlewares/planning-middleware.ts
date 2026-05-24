/**
 * DeepCoder — Planning Middleware
 *
 * Implements Plan/Act dual-mode switching:
 * - Plan mode: read-only tools only (grep, glob, read)
 * - Act mode: full toolset (plan tools + write_file, edit_file)
 *
 * Parses LLM output to detect plan generation and trigger state transitions.
 * Enforces FR-027 double safety: write/edit tools blocked during planning states.
 */

import type { ToolDefinition } from '@/tools/types';
import type { PlanStep } from '@/lib/types';
import type { ToolRegistry } from '@/tools/tool-registry';
import type { AgentStateMachine } from '@/agent/state-machine';

// ─── Public interfaces ─────────────────────────────────────────────

export interface PlanningContext {
  taskId: string;
  state: { currentState: string };
  tools: ToolDefinition[];
  modelOutput?: string;
}

export interface PlanningResult {
  planDetected: boolean;
  plan?: {
    id: string;
    title: string;
    steps: PlanStep[];
    affectedFiles: string[];
    rawMarkdown: string;
  };
  tools: ToolDefinition[];
  stateTransition?: { from: string; event: string; to: string };
  error?: string;
}

// ─── Plan detection regex patterns ─────────────────────────────────

/** Matches ## 修改文件 or ## Affected Files header */
const AFFECTED_FILES_RE = /##\s*(?:修改文件|Affected?\s*Files)/i;

/** Matches ### 步骤 N or ### Step N header */
const STEP_HEADER_RE = /###\s*(?:步骤|Step)\s*\d/i;

/** Matches ### 步骤 N: description or ### Step N: description */
const STEP_EXTRACT_RE = /###\s*(?:步骤|Step)\s*(\d+):?\s*(.+?)(?:\n|$)/gi;

/** Matches ## 计划: title or ## Plan: title */
const TITLE_RE = /##\s*(?:计划|Plan):?\s*(.+?)(?:\n|$)/i;

/** Matches the affected files section content: lines starting with - or * */
const FILE_LIST_ITEM_RE = /^\s*[-*]\s+(.+)/;

// ─── PlanningMiddleware ────────────────────────────────────────────

export class PlanningMiddleware {
  private toolRegistry: ToolRegistry;
  private stateMachine: AgentStateMachine;

  constructor(toolRegistry: ToolRegistry, stateMachine: AgentStateMachine) {
    this.toolRegistry = toolRegistry;
    this.stateMachine = stateMachine;
  }

  /**
   * Switch to Plan mode — returns read-only tools only.
   */
  setPlanMode(): ToolDefinition<unknown, unknown>[] {
    return this.toolRegistry.planTools();
  }

  /**
   * Switch to Act mode — returns full toolset including write/edit.
   */
  setActMode(): ToolDefinition<unknown, unknown>[] {
    return this.toolRegistry.actTools();
  }

  /**
   * Parse LLM output to detect if a plan was generated.
   *
   * Detects plans by looking for:
   * - `## 修改文件` or `## Affected Files` section headers
   * - `### 步骤 N:` or `### Step N:` step markers
   *
   * When a plan is detected and the current state is 'planning',
   * triggers state transition to 'plan-review'.
   */
  afterModelOutput(context: PlanningContext): PlanningResult {
    const { taskId, state, tools, modelOutput } = context;

    // Empty output → no plan
    if (!modelOutput || modelOutput.trim() === '') {
      return {
        planDetected: false,
        tools,
      };
    }

    // Check for plan markers
    const hasAffectedFiles = AFFECTED_FILES_RE.test(modelOutput);
    const hasSteps = STEP_HEADER_RE.test(modelOutput);

    if (!hasAffectedFiles && !hasSteps) {
      return {
        planDetected: false,
        tools,
      };
    }

    // Extract title
    let title = 'Untitled Plan';
    const titleMatch = TITLE_RE.exec(modelOutput);
    if (titleMatch) {
      title = titleMatch[1].trim();
    }

    // Extract affected files from the affected-files section
    const affectedFiles = this.extractAffectedFiles(modelOutput);

    // Extract steps from step headers
    const steps = this.extractSteps(modelOutput);

    const plan = {
      id: `plan-${taskId}`,
      title,
      steps,
      affectedFiles,
      rawMarkdown: modelOutput,
    };

    // Trigger state transition if the agent is in 'planning' state
    let stateTransition: PlanningResult['stateTransition'];
    if (state.currentState === 'planning') {
      const nextState = this.stateMachine.transition('planning', 'plan_generated');
      stateTransition = {
        from: 'planning',
        event: 'plan_generated',
        to: nextState,
      };
    }

    return {
      planDetected: true,
      plan,
      tools,
      stateTransition,
    };
  }

  /**
   * Check if a tool is allowed in the current agent state.
   *
   * FR-027 double safety: write_file and edit_file are NEVER allowed
   * during 'planning' or 'plan-review' states.
   */
  checkToolAllowed(
    toolName: string,
    currentState: string,
  ): { allowed: boolean; error?: string } {
    const WRITE_TOOLS = new Set(['write_file', 'edit_file']);
    const READ_ONLY_STATES = new Set(['planning', 'plan-review']);

    if (WRITE_TOOLS.has(toolName) && READ_ONLY_STATES.has(currentState)) {
      return {
        allowed: false,
        error: `工具 "${toolName}" 在 "${currentState}" 模式下不可用。Plan 阶段只能使用只读工具。`,
      };
    }

    return { allowed: true };
  }

  // ─── Private helpers ───────────────────────────────────────────

  /**
   * Extract affected file paths from the model output.
   *
   * Looks for lines like `- src/file.ts` or `* src/file.ts` within
   * the `## 修改文件` / `## Affected Files` section.
   */
  private extractAffectedFiles(text: string): string[] {
    const files: string[] = [];

    // Find the affected-files section
    const sectionMatch = text.match(
      /##\s*(?:修改文件|Affected?\s*Files).*?\n([\s\S]*?)(?=\n##|\n###|$)/i,
    );

    if (!sectionMatch) return files;

    const lines = sectionMatch[1].split('\n');
    for (const line of lines) {
      const fileMatch = FILE_LIST_ITEM_RE.exec(line);
      if (fileMatch) {
        files.push(fileMatch[1].trim());
      }
    }

    return files;
  }

  /**
   * Extract plan steps from the model output.
   *
   * Looks for `### 步骤 N: description` or `### Step N: description` patterns.
   */
  private extractSteps(text: string): PlanStep[] {
    const steps: PlanStep[] = [];

    // Reset the regex lastIndex since it's global
    STEP_EXTRACT_RE.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = STEP_EXTRACT_RE.exec(text)) !== null) {
      steps.push({
        index: parseInt(match[1], 10),
        description: match[2].trim(),
        estimatedTool: 'unknown',
      });
    }

    return steps;
  }
}
