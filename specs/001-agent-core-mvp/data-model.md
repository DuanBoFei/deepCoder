# Data Model: DeepCoder Agent Core MVP

**Phase 1 Output** | **Date**: 2026-05-24

## 1. 核心实体

### Task（任务）

```typescript
interface Task {
  id: string;                   // UUID v4
  input: string;                // 用户原始输入（1-2000 字符，FR-001）
  createdAt: number;            // Unix timestamp ms
  state: TaskState;             // 当前状态
  plan?: Plan;                  // 关联的计划（Plan 生成后设置）
  changes: Change[];            // 关联的文件变更列表
  toolCalls: ToolCall[];        // 工具调用历史
  error?: TaskError;            // 错误信息（失败时设置）
}

type TaskState =
  | "idle"                       // 等待用户输入
  | "planning"                   // Plan 模式：Agent 只读探索代码库
  | "plan-review"                // 等待用户审批计划
  | "acting"                     // Act 模式：Agent 执行文件修改
  | "paused"                     // 用户暂停（FR-008）
  | "diff-review"                // 等待用户审阅 Diff
  | "completed"                  // 用户 Accept 所有变更
  | "failed";                    // API 错误或不可恢复错误
```

### Plan（计划）

```typescript
interface Plan {
  id: string;                   // UUID v4
  taskId: string;               // 关联 Task
  title: string;                // 计划标题（Agent 生成）
  steps: PlanStep[];            // 执行步骤
  affectedFiles: string[];      // 预估修改的文件路径列表
  rawMarkdown: string;          // Agent 原始 Markdown 输出（FR-004）
  editedByUser?: boolean;       // 用户是否编辑过计划文本
  userEditedMarkdown?: string;  // 用户编辑后的版本（FR-006）
  createdAt: number;
  reviewedAt?: number;          // 审批时间
  reviewDecision?: "approved" | "rejected" | "modified";
}

interface PlanStep {
  index: number;                // 步骤序号（1-based）
  description: string;          // 步骤说明
  estimatedTool: string;        // 预估使用的工具
  file?: string;                // 目标文件（如适用）
}
```

### Change（文件变更）

```typescript
interface Change {
  id: string;                   // UUID v4
  taskId: string;               // 关联 Task
  filePath: string;             // 相对于项目根目录的文件路径
  originalContent: string;      // 修改前内容
  modifiedContent: string;      // 修改后内容
  diffHunks: DiffHunk[];        // jsdiff 生成的变更块
  status: "pending" | "accepted" | "rejected";
  isBinary: boolean;            // 是否二进制文件
  isSensitive: boolean;         // 是否敏感文件（.env 等）
  byteChange: number;           // 文件大小变更（字节）
  createdAt: number;
  reviewedAt?: number;
}

interface DiffHunk {
  oldStart: number;             // 原始文件起始行号
  oldLines: number;             // 原始文件变更行数
  newStart: number;             // 新文件起始行号
  newLines: number;             // 新文件变更行数
  lines: DiffLine[];            // 变更行列表
}

interface DiffLine {
  type: "context" | "added" | "removed";
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}
```

### ToolCall（工具调用）

```typescript
interface ToolCall {
  id: string;                   // UUID v4
  taskId: string;               // 关联 Task
  toolName: string;             // 工具名称（grep / glob / read / write_file / edit_file）
  args: Record<string, unknown>; // 工具参数
  result?: ToolResult;
  startTime: number;
  endTime?: number;
  status: "running" | "success" | "failed" | "blocked";
}

interface ToolResult {
  output: string;               // 工具输出文本
  elapsed: number;              // 执行耗时（ms）
  truncated?: boolean;          // 输出是否被截断
  errorCode?: string;           // 错误码（如 "PATH_OUT_OF_BOUNDS"）
}
```

### Approval（审批记录）

```typescript
interface Approval {
  id: string;                   // UUID v4
  taskId: string;               // 关联 Task
  targetType: "plan" | "change"; // 审批目标类型
  targetId: string;             // Plan.id 或 Change.id
  decision: "approved" | "rejected" | "modified";
  note?: string;                // 用户可选备注
  createdAt: number;
}
```

## 2. 实体关系

```
Task (1) ────── (0..1) Plan
Task (1) ────── (0..N) Change
Task (1) ────── (0..N) ToolCall
Task (1) ────── (0..N) Approval
Plan  (1) ────── (1..N) PlanStep
Change(1) ────── (1..N) DiffHunk
DiffHunk(1) ──── (1..N) DiffLine
Approval(1) ──── (1) Plan | Change
```

## 3. 状态转换规则

```
idle ──────────→ planning          [用户发送任务]
planning ──────→ plan-review       [Agent 生成 Plan 完成]
planning ──────→ failed            [API 调用失败且重试耗尽]
plan-review ───→ acting            [用户批准 Plan]
plan-review ───→ idle              [用户拒绝 Plan 或点击"重新生成"→ 重新进入 planning]
acting ────────→ paused            [用户点击"暂停" (FR-008)]
acting ────────→ diff-review       [Agent 完成所有文件修改]
acting ────────→ failed            [API 错误或不可恢复错误]
paused ────────→ acting            [用户点击"继续"]
paused ────────→ idle              [用户点击"取消任务" (FR-009)]
diff-review ───→ completed         [用户 Accept 所有 Change]
diff-review ───→ idle              [用户 Reject 所有 Change 后返回]
completed ─────→ idle              [用户发送新任务]
failed ────────→ planning          [用户点击"重试"，从上次审批点恢复 (FR-010)]
```

## 4. 验证规则

| 实体 | 规则 | 来源 |
|------|------|------|
| Task.input | `1 ≤ len ≤ 2000`，非空，非纯空白 | FR-001 |
| Task.state | 仅允许上述 `TaskState` 枚举值 | SC-005 |
| Plan.affectedFiles | 至少包含 1 个文件路径 | US-1 |
| Plan.steps | 至少包含 1 个步骤 | US-1 |
| Change.filePath | 必须在项目根目录边界内 | FR-029 |
| Change.filePath | 不在系统目录黑名单（`/etc`, `C:\Windows` 等） | FR-020 |
| Change.filePath | 不经过符号链接跳出工作区 | FR-029 |
| ToolCall 写入工具 | 仅 Act 模式可调用 | FR-002, FR-003 |
| Approval | `targetId` 必须引用存在的 Plan 或 Change | FR-017 |

## 5. 内存存储（v1.0）

v1.0 所有数据仅存浏览器内存 + Node.js 进程内存，无持久化：

- **Task/Plan/Change/Approval/ToolCall** — 存储在 Next.js API Route 请求上下文的 `Map<string, T>` 中
- **会话结束** — 页面关闭或服务端进程重启后所有数据丢失
- **后续** — v1.1 引入 `better-sqlite3` 持久化（参考 constitution 原则 I），或使用 DeepAgents `MemorySaver` 的序列化能力
