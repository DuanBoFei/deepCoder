/**
 * Agent 工具集 TypeScript 接口契约
 *
 * 定义所有 Agent 可调用工具的输入/输出签名。
 * Plan 模式下仅暴露只读工具（search/read），Act 模式暴露全部工具。
 */

// ─── 工具基础类型 ────────────────────────────────────────────

export interface ToolDefinition<TInput = unknown, TOutput = unknown> {
  name: string;
  description: string;
  schema: ToolSchema; // Zod schema → JSON Schema
  mode: "plan" | "act" | "both"; // 可在哪些模式使用
  execute: (input: TInput) => Promise<TOutput>;
}

export interface ToolSchema {
  parameters: Record<string, unknown>; // JSON Schema 格式
  required: string[];
}

// ─── 只读工具（Plan 模式） ────────────────────────────────────

/** ripgrep 正则搜索 */
export interface GrepInput {
  pattern: string; // 正则表达式（ripgrep 语法）
  path?: string; // 搜索根目录，默认项目根目录
  glob?: string; // 文件 glob 过滤，如 "*.ts"
  maxResults?: number; // 最大结果数，默认 500
  caseSensitive?: boolean;
}

export interface GrepMatch {
  file: string; // 相对路径
  line: number; // 行号（1-based）
  column: number; // 列号（1-based）
  content: string; // 匹配行内容
  matchStart: number; // 匹配在行中的起始位置
  matchEnd: number; // 匹配在行中的结束位置
}

export interface GrepOutput {
  matches: GrepMatch[];
  totalCount: number;
  truncated: boolean; // 结果是否被截断（>500 条）
  elapsed: number; // 搜索耗时（ms）
}

/** 文件 glob 匹配 */
export interface GlobInput {
  pattern: string; // glob 模式，如 "src/**/*.ts"
  path?: string; // 搜索根目录
  ignoreGitignore?: boolean; // 是否忽略 .gitignore，默认 false
}

export interface GlobOutput {
  files: string[]; // 匹配的文件路径列表
  count: number;
  elapsed: number;
}

/** 文件内容读取 */
export interface ReadInput {
  filePath: string; // 相对于项目根目录的文件路径
  offset?: number; // 起始行号（0-based），默认 0
  limit?: number; // 读取行数，默认 500
}

export interface ReadOutput {
  content: string; // 文件内容
  totalLines: number; // 文件总行数
  startLine: number; // 返回的起始行号
  endLine: number; // 返回的结束行号
  truncated: boolean;
  byteSize: number; // 文件大小（字节）
}

// ─── 写入工具（Act 模式 + 审批门控） ──────────────────────────

/** 文件写入（需审批） */
export interface WriteFileInput {
  filePath: string; // 相对于项目根目录
  content: string; // 新文件内容
}

export interface WriteFileOutput {
  filePath: string;
  byteSize: number;
  approvalRequired: true; // 永远为 true（FR-026）
  diff?: UnifiedDiff; // 若文件已存在，返回 diff
}

/** 文件编辑（需审批） */
export interface EditFileInput {
  filePath: string;
  oldString: string; // 要替换的精确文本
  newString: string; // 替换后的文本
  replaceAll?: boolean; // 是否替换所有出现，默认 false
}

export interface EditFileOutput {
  filePath: string;
  replaced: number; // 实际替换次数
  approvalRequired: true;
  diff: UnifiedDiff;
}

// ─── 审批状态 ────────────────────────────────────────────────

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
  header: string; // 如 "@@ -1,5 +1,6 @@"
  lines: DiffLine[];
}

export interface DiffLine {
  type: "context" | "added" | "removed";
  content: string;
}
