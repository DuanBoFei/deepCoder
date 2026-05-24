// DeepCoder — Approval Middleware
// Creates interrupt points in the Agent flow for HITL plan and file-write approval.

import type { PlanStep, TaskState } from '@/lib/types';
import type {
  ApprovalEngine,
  ApprovalRequest,
  ApprovalResponse,
  ApprovalSession,
  PlanApprovalPayload,
  FileWriteApprovalPayload,
} from '@/hitl/approval-engine';
import type { AgentStateMachine } from '@/agent/state-machine';

export interface ApprovalContext {
  taskId: string;
  state: { currentState: string };
  plan?: {
    id: string;
    title: string;
    steps: PlanStep[];
    affectedFiles: string[];
    rawMarkdown: string;
  };
  pendingChanges: Array<{
    changeId: string;
    filePath: string;
    addedLines: number;
    removedLines: number;
    isBinary: boolean;
    isSensitive: boolean;
  }>;
}

export class ApprovalMiddleware {
  private engine: ApprovalEngine;
  private stateMachine: AgentStateMachine;

  constructor(approvalEngine: ApprovalEngine, stateMachine: AgentStateMachine) {
    this.engine = approvalEngine;
    this.stateMachine = stateMachine;
  }

  /**
   * Request plan approval from the user.
   *
   * Creates a plan_approval request and waits for the user decision.
   * On approval/modification → transitions state to 'acting'.
   * On rejection → transitions state back to 'idle'.
   */
  async requestPlanApproval(context: ApprovalContext): Promise<ApprovalResponse> {
    if (!context.plan) {
      throw new Error('No plan in context for plan approval request');
    }

    const payload: PlanApprovalPayload = {
      planId: context.plan.id,
      title: context.plan.title,
      steps: context.plan.steps.map((s) => ({
        index: s.index,
        description: s.description,
        estimatedTool: s.estimatedTool,
        file: s.file,
      })),
      affectedFiles: context.plan.affectedFiles,
      rawMarkdown: context.plan.rawMarkdown,
    };

    const request: ApprovalRequest = {
      gate: 'plan_approval',
      requestId: `plan-${context.taskId}`,
      payload,
      timeout: 300000, // 5 min for plan review (PLAN_TIMEOUT_MS)
    };

    const response = await this.engine.requestApproval(request);

    const currentState = context.state.currentState as TaskState;
    if (response.decision === 'rejected') {
      this.stateMachine.transition(currentState, 'plan_rejected');
    } else {
      // 'approved' or 'modified' both indicate plan acceptance
      this.stateMachine.transition(currentState, 'plan_approved');
    }

    return response;
  }

  /**
   * Request file write approval for one or more changes.
   *
   * Creates a file_write_approval request for the first change.
   * If the user responds with applyToAll, the decision applies to all changes.
   */
  async requestFileWriteApproval(
    context: ApprovalContext,
    changes: ApprovalContext['pendingChanges'],
  ): Promise<ApprovalResponse> {
    if (changes.length === 0) {
      throw new Error('No changes to approve');
    }

    const firstChange = changes[0];
    const payload: FileWriteApprovalPayload = {
      changeId: firstChange.changeId,
      filePath: firstChange.filePath,
      addedLines: firstChange.addedLines,
      removedLines: firstChange.removedLines,
      isBinary: firstChange.isBinary,
      isSensitive: firstChange.isSensitive,
      canSkip: false,
    };

    const request: ApprovalRequest = {
      gate: 'file_write_approval',
      requestId: `fw-${firstChange.changeId}`,
      payload,
      timeout: 120000, // 2 min for file write approval
    };

    const response = await this.engine.requestApproval(request);

    return response;
  }

  /**
   * Get all pending approval sessions from the engine.
   */
  getPendingApprovals(): ApprovalSession[] {
    return this.engine.getPendingSessions();
  }
}
