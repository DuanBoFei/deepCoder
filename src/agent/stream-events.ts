/**
 * SSE Stream event payload types
 * Copied from specs/001-agent-core-mvp/contracts/stream-events.ts
 * SSEMessage wrapper removed for internal use.
 */

// ─── Event Type ──────────────────────────────────────────────

export type StreamEventType =
  | "status"
  | "stream"
  | "tool_call"
  | "tool_result"
  | "plan"
  | "interrupt"
  | "error"
  | "heartbeat"
  | "done";

// ─── Event Payloads ──────────────────────────────────────────

export interface StatusEvent {
  type: "status";
  state: "idle" | "planning" | "plan-review" | "acting" | "paused" | "diff-review" | "completed" | "failed";
  timestamp: number;
}

export interface StreamEvent {
  type: "stream";
  token: string;
  index: number;
}

export interface ToolCallEvent {
  type: "tool_call";
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
  displayName: string;
  timestamp: number;
}

export interface ToolResultEvent {
  type: "tool_result";
  toolCallId: string;
  toolName: string;
  output: string;
  elapsed: number;
  status: "success" | "failed" | "blocked";
  errorCode?: string;
  truncated?: boolean;
  resultCount?: number;
}

export interface PlanStepStream {
  index: number;
  description: string;
  estimatedTool: string;
  file?: string;
}

export interface PlanEvent {
  type: "plan";
  plan: {
    id: string;
    title: string;
    steps: PlanStepStream[];
    affectedFiles: string[];
    rawMarkdown: string;
  };
}

export interface PlanApprovalInterrupt {
  planId: string;
  title: string;
  steps: PlanStepStream[];
  affectedFiles: string[];
  rawMarkdown: string;
}

export interface FileWriteApprovalInterrupt {
  changeId: string;
  filePath: string;
  addedLines: number;
  removedLines: number;
  isBinary: boolean;
  isSensitive: boolean;
  canSkip: boolean;
}

export interface InterruptEvent {
  type: "interrupt";
  gate: "plan_approval" | "file_write_approval";
  requestId: string;
  payload: PlanApprovalInterrupt | FileWriteApprovalInterrupt;
  timeout: number;
}

export interface ErrorEvent {
  type: "error";
  code: string;
  message: string;
  recoverable: boolean;
  retryFrom?: string;
}

export interface HeartbeatEvent {
  type: "heartbeat";
  timestamp: number;
}

export interface DoneEvent {
  type: "done";
  taskId: string;
  tokenUsed: number;
  elapsed: number;
  changesCount: number;
}

// ─── Union Type ──────────────────────────────────────────────

export type StreamEventPayload =
  | StatusEvent
  | StreamEvent
  | ToolCallEvent
  | ToolResultEvent
  | PlanEvent
  | InterruptEvent
  | ErrorEvent
  | HeartbeatEvent
  | DoneEvent;
