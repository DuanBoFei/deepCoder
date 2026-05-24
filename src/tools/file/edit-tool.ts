/**
 * edit_file tool — prepares a file edit operation for HITL approval.
 * Does NOT write to disk. Instead, finds oldString in the file, computes
 * the replacement, generates a diff, and throws ApprovalRequiredError.
 *
 * Only usable in Act mode.
 */

import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { computeDiff } from '@/diff/compute-diff';
import { ToolError, ApprovalRequiredError } from '@/lib/errors';
import type {
  ToolDefinition,
  EditFileInput,
  EditFileOutput,
} from '@/tools/types';

export interface EditToolDeps {
  workspaceRoot: string;
}

export function createEditTool(deps: EditToolDeps): ToolDefinition<EditFileInput, EditFileOutput> {
  const { workspaceRoot } = deps;

  return {
    name: 'edit_file',
    description:
      'Edit a file by finding and replacing a specific text string. This tool does NOT write directly — it computes the diff and requires user approval before the edit is executed (HITL safety protocol). Use replaceAll to replace all occurrences.',
    schema: {
      parameters: {
        filePath: {
          type: 'string',
          description: 'Path to the file to edit, relative to workspace root',
        },
        oldString: {
          type: 'string',
          description: 'The exact text to find and replace in the file',
        },
        newString: {
          type: 'string',
          description: 'The text to replace oldString with',
        },
        replaceAll: {
          type: 'boolean',
          description: 'Whether to replace all occurrences (default false, only first match)',
        },
      },
      required: ['filePath', 'oldString', 'newString'],
    },
    mode: 'act',
    execute: async (input: EditFileInput): Promise<EditFileOutput> => {
      // Validate required fields
      if (!input.filePath || input.filePath.trim() === '') {
        throw new ToolError('filePath is required', 'MISSING_REQUIRED_PARAMETER');
      }

      const resolvedPath = join(workspaceRoot, input.filePath);
      const fs = await import('node:fs/promises');

      // Read the existing file
      let oldContent: string;
      try {
        await fs.stat(resolvedPath);
        oldContent = await fs.readFile(resolvedPath, 'utf-8');
      } catch {
        throw new ToolError(
          `File not found: ${input.filePath}`,
          'FILE_NOT_FOUND',
        );
      }

      // Find and replace oldString
      const { oldString, newString, replaceAll = false } = input;

      if (replaceAll) {
        // Count occurrences before replacing
        const matchCount = oldContent.split(oldString).length - 1;
        if (matchCount === 0) {
          throw new ToolError(
            `oldString not found in file: ${input.filePath}`,
            'STRING_NOT_FOUND',
          );
        }
        const newContent = oldContent.split(oldString).join(newString);

        const diff = computeDiff(oldContent, newContent, input.filePath);
        const changeId = randomUUID();

        const diffSummary = diff.hunks
          .map((h) => `${h.header}\n${h.lines.map((l) => `${l.type === 'added' ? '+' : l.type === 'removed' ? '-' : ' '}${l.content}`).join('\n')}`)
          .join('\n');

        const output = {
          filePath: input.filePath,
          replaced: matchCount,
          approvalRequired: true as const,
          diff,
        } satisfies EditFileOutput;
        throw new ApprovalRequiredError(
          `File edit requires approval: ${input.filePath}\n${diffSummary}`,
          'edit_file',
          changeId,
          diff,
          output,
        );
      } else {
        // Replace first occurrence only
        const index = oldContent.indexOf(oldString);
        if (index === -1) {
          throw new ToolError(
            `oldString not found in file: ${input.filePath}`,
            'STRING_NOT_FOUND',
          );
        }

        const newContent =
          oldContent.slice(0, index) +
          newString +
          oldContent.slice(index + oldString.length);

        const diff = computeDiff(oldContent, newContent, input.filePath);
        const changeId = randomUUID();

        const diffSummary = diff.hunks
          .map((h) => `${h.header}\n${h.lines.map((l) => `${l.type === 'added' ? '+' : l.type === 'removed' ? '-' : ' '}${l.content}`).join('\n')}`)
          .join('\n');

        const output = {
          filePath: input.filePath,
          replaced: 1,
          approvalRequired: true as const,
          diff,
        } satisfies EditFileOutput;
        throw new ApprovalRequiredError(
          `File edit requires approval: ${input.filePath}\n${diffSummary}`,
          'edit_file',
          changeId,
          diff,
          output,
        );
      }
    },
  };
}
