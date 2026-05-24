/**
 * SSE 流式事件契约
 *
 * 定义 /api/chat SSE 连接中所有可能的事件类型及其 payload 结构。
 * 前端 useStream hook 根据 event.type 分发到对应 UI 状态更新。
 */

// ─── 事件类型枚举 ───────────────────────────────────────────

export type StreamEventType =
  | "status"       // Agent 状态变更
  | "stream"       // LLM Token 流式输出
  | "tool_call"    // 工具调用开始
  | "tool_result"  // 工具调用结果
  | "plan"         // Plan 生成完成
  | "interrupt"    // HITL 审批门控触发
  | "error"        // 错误事件
  | "heartbeat"    // 连接保活
  | "done";        // 任务完成

// ─── 事件 Payload ───────────────────────────────────────────

export interface StatusEvent {
  type: "status";
  state: "planning" | "plan-review" | "acting" | "paused" | "diff-review" | "completed" | "failed";
  timestamp: number;
}

export interface StreamEvent {
  type: "stream";
  token: string;    // 单个 Token 文本
  index: number;    // Token 序号
}

export interface ToolCallEvent {
  type: "tool_call";
  toolCallId: string;
  toolName: string;      // "grep" | "glob" | "read" | "write_file" | "edit_file"
  args: Record<string, unknown>;
  displayName: string;   // 用户可读名称（如 "正在搜索..."）
  timestamp: number;
}

export interface ToolResultEvent {
  type: "tool_result";
  toolCallId: string;
  toolName: string;
  output: string;        // 工具输出文本（可能被截断）
  elapsed: number;       // 执行耗时（ms）
  status: "success" | "failed" | "blocked";
  errorCode?: string;
  truncated?: boolean;
  resultCount?: number;  // 搜索结果数量（仅 grep 工具）
}

export interface PlanEvent {
  type: "plan";
  plan: {
    id: string;
    title: string;
    steps: PlanStep[];
    affectedFiles: string[];
    rawMarkdown: string;
  };
}

export interface PlanStep {
  index: number;
  description: string;
  estimatedTool: string;
  file?: string;
}

export interface InterruptEvent {
  type: "interrupt";
  gate: "plan_approval" | "file_write_approval";
  requestId: string;
  payload: PlanApprovalInterrupt | FileWriteApprovalInterrupt;
  timeout: number;       // 审批超时 ms
}

export interface PlanApprovalInterrupt {
  planId: string;
  title: string;
  steps: PlanStep[];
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
  canSkip: boolean;       // >10 文件时启用"全部批准"
}

export interface ErrorEvent {
  type: "error";
  code: string;          // 错误码
  message: string;       // 用户可读错误消息
  recoverable: boolean;  // 是否可重试
  retryFrom?: string;   // 从哪个审批点恢复（"plan" | "last_accepted_change"）
}

export interface HeartbeatEvent {
  type: "heartbeat";
  timestamp: number;
}

export interface DoneEvent {
  type: "done";
  taskId: string;
  tokenUsed: number;
  elapsed: number;       // 总耗时（秒）
  changesCount: number;  // 修改的文件总数
}

// ─── 联合类型 ───────────────────────────────────────────────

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

// ─── SSE 消息格式 ───────────────────────────────────────────

export interface SSEMessage {
  event: StreamEventType;  // SSE event 字段
  data: StreamEventPayload; // JSON 序列化
}
