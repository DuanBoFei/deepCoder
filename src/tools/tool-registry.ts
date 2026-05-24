/**
 * Tool Registry — manages the set of available tools for each agent mode.
 *
 * Plan mode: read-only tools (grep, glob, read)
 * Act mode: all tools (plan tools + write_file, edit_file)
 *
 * Uses dependency injection so all tools share the same engine instances.
 */

import type { SearchEngine } from '@/context/search-engine';
import type { FileIndexer } from '@/context/file-indexer';
import { createGrepTool } from '@/tools/search/grep-tool';
import { createGlobTool } from '@/tools/search/glob-tool';
import { createReadTool } from '@/tools/search/read-tool';
import { createWriteTool } from '@/tools/file/write-tool';
import { createEditTool } from '@/tools/file/edit-tool';
import type {
  ToolDefinition,
  GrepInput,
  GrepOutput,
  GlobInput,
  GlobOutput,
  ReadInput,
  ReadOutput,
  WriteFileInput,
  WriteFileOutput,
  EditFileInput,
  EditFileOutput,
} from '@/tools/types';

export interface ToolRegistryDeps {
  searchEngine: SearchEngine;
  fileIndexer: FileIndexer;
  workspaceRoot: string;
}

export class ToolRegistry {
  private _grepTool: ToolDefinition<GrepInput, GrepOutput>;
  private _globTool: ToolDefinition<GlobInput, GlobOutput>;
  private _readTool: ToolDefinition<ReadInput, ReadOutput>;
  private _writeTool: ToolDefinition<WriteFileInput, WriteFileOutput>;
  private _editTool: ToolDefinition<EditFileInput, EditFileOutput>;

  constructor(deps: ToolRegistryDeps) {
    const { searchEngine, fileIndexer, workspaceRoot } = deps;

    // Wire dependencies into each tool
    this._grepTool = createGrepTool({ searchEngine, workspaceRoot });
    this._globTool = createGlobTool({ fileIndexer, workspaceRoot });
    this._readTool = createReadTool({ workspaceRoot });
    this._writeTool = createWriteTool({ workspaceRoot });
    this._editTool = createEditTool({ workspaceRoot });
  }

  /**
   * Read-only tools available in Plan mode.
   * These tools cannot modify the filesystem.
   */
  planTools(): ToolDefinition<unknown, unknown>[] {
    return [this._grepTool, this._globTool, this._readTool] as ToolDefinition<unknown, unknown>[];
  }

  /**
   * All tools available in Act mode.
   * Includes plan tools plus write/edit tools that require HITL approval.
   */
  actTools(): ToolDefinition<unknown, unknown>[] {
    return [
      ...this.planTools(),
      this._writeTool,
      this._editTool,
    ] as ToolDefinition<unknown, unknown>[];
  }
}
