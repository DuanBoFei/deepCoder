/**
 * glob tool — wraps FileIndexer.glob() for agent use.
 * Usable in both Plan and Act modes.
 */

import type { FileIndexer } from '@/context/file-indexer';
import { ToolError } from '@/lib/errors';
import type { ToolDefinition, GlobInput, GlobOutput } from '@/tools/types';

export interface GlobToolDeps {
  fileIndexer: FileIndexer;
  workspaceRoot: string;
}

export function createGlobTool(deps: GlobToolDeps): ToolDefinition<GlobInput, GlobOutput> {
  const { fileIndexer, workspaceRoot } = deps;

  return {
    name: 'glob',
    description:
      'Find files matching a glob pattern. Supports standard glob patterns including ** for recursive directory matching. Returns a list of matching file paths.',
    schema: {
      parameters: {
        pattern: {
          type: 'string',
          description: 'Glob pattern to match, e.g. "src/**/*.ts" or "*.json"',
        },
        path: {
          type: 'string',
          description: 'Root directory to search (defaults to workspace root)',
        },
        ignoreGitignore: {
          type: 'boolean',
          description: 'Whether to ignore .gitignore rules (default false)',
        },
      },
      required: ['pattern'],
    },
    mode: 'both',
    execute: async (input: GlobInput): Promise<GlobOutput> => {
      // Validate required fields
      if (!input.pattern || input.pattern.trim() === '') {
        throw new ToolError('pattern is required', 'MISSING_REQUIRED_PARAMETER');
      }

      const startTime = Date.now();

      const files = await fileIndexer.glob(
        input.pattern,
        input.path || workspaceRoot,
      );

      const elapsed = Date.now() - startTime;

      return {
        files,
        count: files.length,
        elapsed,
      };
    },
  };
}
