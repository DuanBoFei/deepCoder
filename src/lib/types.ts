// DeepCoder Agent Core MVP — Shared Type Definitions
// Reference: specs/001-agent-core-mvp/data-model.md

export type TaskState =
  | "idle"
  | "planning"
  | "plan-review"
  | "acting"
  | "paused"
  | "diff-review"
  | "completed"
  | "failed";

export interface Task {
  id: string;
  input: string;
  createdAt: number;
  state: TaskState;
  plan?: Plan;
  changes: Change[];
  toolCalls: ToolCall[];
  error?: TaskError;
}

export interface Plan {
  id: string;
  taskId: string;
  title: string;
  steps: PlanStep[];
  affectedFiles: string[];
  rawMarkdown: string;
  editedByUser?: boolean;
  userEditedMarkdown?: string;
  createdAt: number;
  reviewedAt?: number;
  reviewDecision?: "approved" | "rejected" | "modified";
}

export interface PlanStep {
  index: number;
  description: string;
  estimatedTool: string;
  file?: string;
}

export interface Change {
  id: string;
  taskId: string;
  filePath: string;
  originalContent: string;
  modifiedContent: string;
  diffHunks: DiffHunk[];
  status: "pending" | "accepted" | "rejected";
  isBinary: boolean;
  isSensitive: boolean;
  byteChange: number;
  createdAt: number;
  reviewedAt?: number;
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface DiffLine {
  type: "context" | "added" | "removed";
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

export interface ToolCall {
  id: string;
  taskId: string;
  toolName: string;
  args: Record<string, unknown>;
  result?: ToolResult;
  startTime: number;
  endTime?: number;
  status: "running" | "success" | "failed" | "blocked";
}

export interface ToolResult {
  output: string;
  elapsed: number;
  truncated?: boolean;
  errorCode?: string;
}

export interface Approval {
  id: string;
  taskId: string;
  targetType: "plan" | "change";
  targetId: string;
  decision: "approved" | "rejected" | "modified";
  note?: string;
  createdAt: number;
}

export interface TaskError {
  code: string;
  message: string;
  recoverable: boolean;
}
