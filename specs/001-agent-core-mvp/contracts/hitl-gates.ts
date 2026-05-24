/**
 * HITL 审批门控协议
 *
 * 定义三个不可绕过的安全门控点的输入/输出契约。
 * 所有门控在 Agent Middleware 层强制执行。
 */

// ─── Gate 1: Plan 审批 ──────────────────────────────────────

export interface PlanApprovalRequest {
  gate: "plan_approval";
  plan: {
    id: string;
    title: string;
    steps: PlanStep[];
    affectedFiles: string[];
    rawMarkdown: string;
  };
  taskContext: {
    taskId: string;
    userInput: string;
  };
  timeout: number; // 审批超时（ms），默认 300000（5 分钟）
}

export interface PlanApprovalResponse {
  gate: "plan_approval";
  decision: "approved" | "rejected" | "modified";
  modifiedPlan?: {
    rawMarkdown: string; // 用户修改后的计划文本（FR-006）
  };
}

// ─── Gate 2: 文件写入审批 ───────────────────────────────────

export interface FileWriteApprovalRequest {
  gate: "file_write_approval";
  change: {
    id: string;
    filePath: string;
    diff: UnifiedDiff;
    isBinary: boolean;
    isSensitive: boolean;
    byteChange: number;
  };
  taskContext: {
    taskId: string;
    stepIndex: number;
    totalSteps: number;
  };
  canSkip: boolean; // 是否可跳过（all files > 10 时启用"全部批准" FR-021）
}

export interface FileWriteApprovalResponse {
  gate: "file_write_approval";
  decision: "accepted" | "rejected";
  applyToAll?: boolean; // 是否应用于所有待审批文件（FR-021）
}

// ─── Gate 3: 路径边界检查（自动门控，无用户交互） ────────────

export interface PathGuardCheckResult {
  allowed: boolean;
  reason?: string; // 拒绝原因
  blockedPath: string;
  isOutOfBounds: boolean; // 超出工作区边界
  isSystemPath: boolean; // 系统目录（/etc, C:\Windows 等）
  isSymlinkEscape: boolean; // 通过符号链接跳出
}

// ─── 共享类型 ────────────────────────────────────────────────

export interface PlanStep {
  index: number;
  description: string;
  estimatedTool: string;
  file?: string;
}

export interface UnifiedDiff {
  filePath: string;
  hunks: DiffHunk[];
  oldContent: string;
  newContent: string;
  addedLines: number;
  removedLines: number;
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  header: string;
  lines: DiffLine[];
}

export interface DiffLine {
  type: "context" | "added" | "removed";
  content: string;
}

// ─── 审批会话状态 ───────────────────────────────────────────

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface ApprovalSession {
  gate: "plan_approval" | "file_write_approval";
  requestId: string;
  status: ApprovalStatus;
  resolvedAt?: number;
  response?: PlanApprovalResponse | FileWriteApprovalResponse;
}
