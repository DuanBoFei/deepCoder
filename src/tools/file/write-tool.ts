/**
 * write_file tool — prepares a file write operation for HITL approval.
 * Does NOT write to disk. Instead, computes a diff between old and new content
 * and throws ApprovalRequiredError so the middleware can present it to the user.
 *
 * Only usable in Act mode.
 */

import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { computeDiff } from '@/diff/compute-diff';
import { ToolError, ApprovalRequiredError } from '@/lib/errors';
import type {
  ToolDefinition,
  WriteFileInput,
  WriteFileOutput,
} from '@/tools/types';

export interface WriteToolDeps {
  workspaceRoot: string;
}

export function createWriteTool(deps: WriteToolDeps): ToolDefinition<WriteFileInput, WriteFileOutput> {
  const { workspaceRoot } = deps;

  return {
    name: 'write_file',
    description:
      'Write content to a file. This tool does NOT write directly — it computes the diff and requires user approval before the write is executed (HITL safety protocol).',
    schema: {
      parameters: {
        filePath: {
          type: 'string',
          description: 'Path to the file to write, relative to workspace root',
        },
        content: {
          type: 'string',
          description: 'The complete new content of the file',
        },
      },
      required: ['filePath', 'content'],
    },
    mode: 'act',
    execute: async (input: WriteFileInput): Promise<WriteFileOutput> => {
      // Validate required fields
      if (!input.filePath || input.filePath.trim() === '') {
        throw new ToolError('filePath is required', 'MISSING_REQUIRED_PARAMETER');
      }

      const resolvedPath = join(workspaceRoot, input.filePath);
      const fs = await import('node:fs/promises');
      const byteSize = Buffer.byteLength(input.content, 'utf-8');
      const changeId = randomUUID();

      // Try to read the existing file
      let oldContent = '';
      try {
        await fs.stat(resolvedPath);
        oldContent = await fs.readFile(resolvedPath, 'utf-8');
      } catch {
        // File doesn't exist — this is a new file, oldContent stays ""
      }

      // Compute the diff
      const diff = computeDiff(oldContent, input.content, input.filePath);

      // Build a human-readable diff summary for the error message
      const diffSummary = diff.hunks.length > 0
        ? diff.hunks
            .map((h) => `${h.header}\n${h.lines.map((l) => `${l.type === 'added' ? '+' : l.type === 'removed' ? '-' : ' '}${l.content}`).join('\n')}`)
            .join('\n')
        : `(new file: +${diff.addedLines} lines)`;

      const message = `File write requires approval: ${input.filePath}\n${diffSummary}`;

      const output = {
        filePath: input.filePath,
        byteSize,
        approvalRequired: true as const,
        diff,
      } satisfies WriteFileOutput;

      throw new ApprovalRequiredError(message, 'write_file', changeId, diff, output);
    },
  };
}
