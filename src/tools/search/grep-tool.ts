/**
 * grep tool — wraps SearchEngine.grep() for agent use.
 * Usable in both Plan and Act modes.
 */

import type { SearchEngine } from '@/context/search-engine';
import { ToolError } from '@/lib/errors';
import type { ToolDefinition, GrepInput, GrepOutput } from '@/tools/types';

export interface GrepToolDeps {
  searchEngine: SearchEngine;
  workspaceRoot: string;
}

export function createGrepTool(deps: GrepToolDeps): ToolDefinition<GrepInput, GrepOutput> {
  const { searchEngine, workspaceRoot } = deps;

  return {
    name: 'grep',
    description:
      'Search file contents using ripgrep regular expression matching. Returns file paths, line numbers, and matched content. Supports glob filtering and case sensitivity options.',
    schema: {
      parameters: {
        pattern: {
          type: 'string',
          description: 'Regular expression pattern to search for (ripgrep syntax)',
        },
        path: {
          type: 'string',
          description: 'Root directory to search (defaults to workspace root)',
        },
        glob: {
          type: 'string',
          description: 'File glob filter, e.g. "*.ts" or "src/**/*.tsx"',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum results to return (default 500)',
        },
        caseSensitive: {
          type: 'boolean',
          description: 'Whether search is case-sensitive (default true)',
        },
      },
      required: ['pattern'],
    },
    mode: 'both',
    execute: async (input: GrepInput): Promise<GrepOutput> => {
      // Validate required fields
      if (!input.pattern || input.pattern.trim() === '') {
        throw new ToolError('pattern is required', 'MISSING_REQUIRED_PARAMETER');
      }

      return searchEngine.grep({
        pattern: input.pattern,
        path: input.path || workspaceRoot,
        glob: input.glob,
        maxResults: input.maxResults,
      });
    },
  };
}
