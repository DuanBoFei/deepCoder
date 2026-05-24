/**
 * Agent tool type definitions
 * Mirrors specs/001-agent-core-mvp/contracts/agent-tools.ts
 */

import type { GrepMatch } from '@/context/search-engine';

export type { GrepMatch };

// ─── Tool base types ─────────────────────────────────────────────

export interface ToolDefinition<TInput = unknown, TOutput = unknown> {
  name: string;
  description: string;
  schema: ToolSchema;
  mode: 'plan' | 'act' | 'both';
  execute: (input: TInput) => Promise<TOutput>;
}

export interface ToolSchema {
  parameters: Record<string, unknown>;
  required: string[];
}

// ─── Grep tool ───────────────────────────────────────────────────

export interface GrepInput {
  pattern: string;
  path?: string;
  glob?: string;
  maxResults?: number;
  caseSensitive?: boolean;
}

export interface GrepOutput {
  matches: GrepMatch[];
  totalCount: number;
  truncated: boolean;
  elapsed: number;
}

// ─── Glob tool ───────────────────────────────────────────────────

export interface GlobInput {
  pattern: string;
  path?: string;
  ignoreGitignore?: boolean;
}

export interface GlobOutput {
  files: string[];
  count: number;
  elapsed: number;
}

// ─── Read tool ───────────────────────────────────────────────────

export interface ReadInput {
  filePath: string;
  offset?: number;
  limit?: number;
}

export interface ReadOutput {
  content: string;
  totalLines: number;
  startLine: number;
  endLine: number;
  truncated: boolean;
  byteSize: number;
}

// ─── Write file tool ─────────────────────────────────────────────

export interface WriteFileInput {
  filePath: string;
  content: string;
}

export interface WriteFileOutput {
  filePath: string;
  byteSize: number;
  approvalRequired: true;
  diff?: UnifiedDiff;
}

// ─── Edit file tool ──────────────────────────────────────────────

export interface EditFileInput {
  filePath: string;
  oldString: string;
  newString: string;
  replaceAll?: boolean;
}

export interface EditFileOutput {
  filePath: string;
  replaced: number;
  approvalRequired: true;
  diff: UnifiedDiff;
}

// ─── Diff types ──────────────────────────────────────────────────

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
  type: 'context' | 'added' | 'removed';
  content: string;
}
