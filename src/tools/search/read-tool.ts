/**
 * read tool — reads file content from disk using Node.js fs/promises.
 * Usable in both Plan and Act modes (read-only, safe).
 */

import { join } from 'node:path';
import { ToolError } from '@/lib/errors';
import { MAX_FILE_SIZE } from '@/lib/constants';
import type { ToolDefinition, ReadInput, ReadOutput } from '@/tools/types';

export interface ReadToolDeps {
  workspaceRoot: string;
}

export function createReadTool(deps: ReadToolDeps): ToolDefinition<ReadInput, ReadOutput> {
  const { workspaceRoot } = deps;

  return {
    name: 'read',
    description:
      'Read the contents of a file from disk. Returns the file content with line number information. Supports offset and limit for reading specific portions of large files.',
    schema: {
      parameters: {
        filePath: {
          type: 'string',
          description: 'Path to the file to read, relative to workspace root',
        },
        offset: {
          type: 'number',
          description: 'Starting line number (0-based), default 0',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of lines to read, default 500',
        },
      },
      required: ['filePath'],
    },
    mode: 'both',
    execute: async (input: ReadInput): Promise<ReadOutput> => {
      // Validate required fields
      if (!input.filePath || input.filePath.trim() === '') {
        throw new ToolError('filePath is required', 'MISSING_REQUIRED_PARAMETER');
      }

      const { offset = 0, limit = 500 } = input;

      // Resolve path relative to workspace root
      const resolvedPath = join(workspaceRoot, input.filePath);

      const fs = await import('node:fs/promises');

      // Get file stats for size
      let stats;
      try {
        stats = await fs.stat(resolvedPath);
      } catch {
        throw new ToolError(
          `File not found: ${input.filePath}`,
          'FILE_NOT_FOUND',
        );
      }

      const byteSize = stats.size;

      // Reject files larger than max
      if (byteSize > MAX_FILE_SIZE) {
        throw new ToolError(
          `File too large: ${input.filePath} (${byteSize} bytes, max ${MAX_FILE_SIZE})`,
          'FILE_TOO_LARGE',
        );
      }

      // Read the file
      let rawContent: string;
      try {
        rawContent = await fs.readFile(resolvedPath, 'utf-8');
      } catch (err: unknown) {
        throw new ToolError(
          `Failed to read file: ${input.filePath} (${(err as Error)?.message || 'unknown error'})`,
          'READ_ERROR',
        );
      }

      // Split into lines
      const lines = rawContent.split('\n');

      // Compute totalLines: the split always produces one more element than
      // there are newline chars, but if the file ends with \n the last element
      // is an empty string that doesn't represent a real line.
      const totalLines = rawContent.endsWith('\n') ? lines.length - 1 : lines.length;

      const clampedOffset = Math.max(0, Math.min(offset, totalLines));
      const endLine = Math.min(clampedOffset + limit, totalLines);

      const selectedLines = lines.slice(clampedOffset, endLine);
      const content = selectedLines.join('\n') + (endLine < totalLines || rawContent.endsWith('\n') ? '\n' : '');

      const truncated = endLine < totalLines;

      return {
        content,
        totalLines,
        startLine: clampedOffset + 1, // 0-based offset → 1-based startLine
        endLine,
        truncated,
        byteSize,
      };
    },
  };
}
