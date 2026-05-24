import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { computeDiff, applyPatch } from '@/diff/compute-diff';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import type { UnifiedDiff } from '@/tools/types';

describe('computeDiff', () => {
  it('returns correct filePath in diff', () => {
    const diff = computeDiff('hello', 'world', 'src/test.ts');
    expect(diff.filePath).toBe('src/test.ts');
  });

  it('returns empty hunks for identical content', () => {
    const diff = computeDiff('same', 'same', 'file.ts');
    expect(diff.hunks).toHaveLength(0);
  });

  it('detects added lines', () => {
    const diff = computeDiff(
      'line1\nline2',
      'line1\nline1.5\nline2',
      'file.ts',
    );
    expect(diff.hunks.length).toBeGreaterThan(0);
    const addedLines = diff.hunks.flatMap((h) =>
      h.lines.filter((l) => l.type === 'added'),
    );
    expect(addedLines.length).toBeGreaterThan(0);
    expect(addedLines[0].content).toBe('line1.5');
  });

  it('detects removed lines', () => {
    const diff = computeDiff(
      'line1\nline2\nline3',
      'line1\nline3',
      'file.ts',
    );
    expect(diff.hunks.length).toBeGreaterThan(0);
    const removedLines = diff.hunks.flatMap((h) =>
      h.lines.filter((l) => l.type === 'removed'),
    );
    expect(removedLines.length).toBeGreaterThan(0);
  });

  it('counts addedLines correctly', () => {
    const diff = computeDiff(
      'a\nb\nc\n',
      'a\nb\nb2\nc\nd\n',
      'file.ts',
    );
    // The diff lib counts lines: 2 added (b2, d)
    expect(diff.addedLines).toBeGreaterThanOrEqual(2);
  });

  it('counts removedLines correctly', () => {
    const diff = computeDiff(
      'a\nb\nc\nd\n',
      'a\nc\n',
      'file.ts',
    );
    expect(diff.removedLines).toBeGreaterThanOrEqual(2);
  });

  it('handles multi-hunk diffs', () => {
    const oldContent =
      'line1\nline2\nline3\nline4\nline5\nline6\nline7\nline8';
    const newContent =
      'line1\nline2-MOD\nline3\nline4-MOD\nline5\nline6-MOD\nline7\nline8';
    const diff = computeDiff(oldContent, newContent, 'file.ts');
    // With 3 separate modifications across the file, we may get multiple hunks
    // The key assertion is that we detect all 3 changes
    const changedLines = diff.hunks.flatMap((h) =>
      h.lines.filter((l) => l.type === 'added' || l.type === 'removed'),
    );
    expect(changedLines.length).toBe(6);
    expect(diff.addedLines).toBe(3);
    expect(diff.removedLines).toBe(3);
  });

  it('preserves oldContent in diff', () => {
    const oldContent = 'original content';
    const newContent = 'new content';
    const diff = computeDiff(oldContent, newContent, 'file.ts');
    expect(diff.oldContent).toBe(oldContent);
  });

  it('preserves newContent in diff', () => {
    const oldContent = 'original';
    const newContent = 'modified';
    const diff = computeDiff(oldContent, newContent, 'file.ts');
    expect(diff.newContent).toBe(newContent);
  });
});

describe('applyPatch', () => {
  let tmpDir: string;
  let filePath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deepcoder-diff-'));
    filePath = path.join(tmpDir, 'test.ts');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('writes newContent to disk', () => {
    const oldContent = 'old';
    const newContent = 'new content';
    const diff = computeDiff(oldContent, newContent, filePath);

    // Write old content first
    fs.writeFileSync(filePath, oldContent);

    // Apply patch with workspaceRoot = tmpDir
    applyPatch(tmpDir, filePath, diff);

    const written = fs.readFileSync(filePath, 'utf-8');
    expect(written).toBe(newContent);
  });

});
