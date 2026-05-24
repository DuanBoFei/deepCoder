/**
 * Diff compute engine.
 *
 * Generates UnifiedDiff from old/new content using the `diff` library,
 * and applies approved diffs to disk.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { structuredPatch } from 'diff';
import { PathGuard } from '@/hitl/path-guard';
import type { UnifiedDiff, DiffHunk, DiffLine } from '@/tools/types';

function buildHeader(oldStart: number, oldLines: number, newStart: number, newLines: number): string {
  return `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`;
}

function countLines(hunks: DiffHunk[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const hunk of hunks) {
    for (const line of hunk.lines) {
      if (line.type === 'added') added++;
      if (line.type === 'removed') removed++;
    }
  }
  return { added, removed };
}

/**
 * Generate a UnifiedDiff between old and new content for a given file.
 */
export function computeDiff(
  oldContent: string,
  newContent: string,
  filePath: string,
): UnifiedDiff {
  const patch = structuredPatch(
    filePath,
    filePath,
    oldContent,
    newContent,
    undefined,
    undefined,
  );

  const hunks: DiffHunk[] = patch.hunks.map((h) => ({
    oldStart: h.oldStart,
    oldLines: h.oldLines,
    newStart: h.newStart,
    newLines: h.newLines,
    header: buildHeader(h.oldStart, h.oldLines, h.newStart, h.newLines),
    lines: h.lines.map((l): DiffLine => {
      const firstChar = l[0];
      let type: DiffLine['type'] = 'context';
      let content = l;
      if (firstChar === '+') {
        type = 'added';
        content = l.slice(1);
      } else if (firstChar === '-') {
        type = 'removed';
        content = l.slice(1);
      } else if (firstChar === ' ') {
        content = l.slice(1);
      }
      return { type, content };
    }),
  }));

  const { added, removed } = countLines(hunks);

  return {
    filePath,
    hunks,
    oldContent,
    newContent,
    addedLines: added,
    removedLines: removed,
  };
}

/**
 * Apply an approved diff to disk by writing newContent to the file path.
 * Enforces workspace boundary via PathGuard before writing.
 */
export function applyPatch(workspaceRoot: string, filePath: string, diff: UnifiedDiff): void {
  const guard = new PathGuard(workspaceRoot);
  const result = guard.check(filePath);
  if (!result.allowed) {
    throw new Error(result.reason ?? 'PathGuard rejected file path');
  }

  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(filePath, diff.newContent, 'utf-8');
}
