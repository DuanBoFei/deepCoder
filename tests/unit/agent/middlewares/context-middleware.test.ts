import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ContextMiddleware } from '@/agent/middlewares/context-middleware';
import { FileIndexer } from '@/context/file-indexer';
import { MAX_STEPS, MAX_TOKENS, TOKEN_WARN_THRESHOLD } from '@/lib/constants';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';

function createMockFileIndexer(): FileIndexer {
  const indexer = new FileIndexer();
  vi.spyOn(indexer, 'scan').mockResolvedValue([
    {
      name: 'src',
      path: '/workspace/src',
      type: 'folder' as const,
      children: [
        { name: 'index.ts', path: '/workspace/src/index.ts', type: 'file' as const },
        { name: 'app.ts', path: '/workspace/src/app.ts', type: 'file' as const },
      ],
    },
    { name: 'package.json', path: '/workspace/package.json', type: 'file' as const },
    { name: 'tsconfig.json', path: '/workspace/tsconfig.json', type: 'file' as const },
  ]);
  return indexer;
}

describe('ContextMiddleware', () => {
  let fileIndexer: FileIndexer;
  let workspaceRoot: string;

  beforeEach(() => {
    fileIndexer = createMockFileIndexer();
    workspaceRoot = '/workspace';
  });

  describe('beforeModel', () => {
    it('returns system prompt containing workspaceRoot', async () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });
      const result = await mw.beforeModel(0, 0);

      expect(result.systemPrompt).toContain(workspaceRoot);
    });

    it('returns empty contextFiles when no AGENTS.md exists', async () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });
      const result = await mw.beforeModel(0, 0);

      expect(result.contextFiles).toEqual([]);
    });

    it('includes AGENTS.md content when file exists', async () => {
      const tmpDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'deepcoder-test-'),
      );
      try {
        const agentsContent = '# Project Instructions\nTest project rules.';
        fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), agentsContent);

        const tmpIndexer = new FileIndexer();
        vi.spyOn(tmpIndexer, 'scan').mockResolvedValue([]);

        const mw = new ContextMiddleware({
          fileIndexer: tmpIndexer,
          workspaceRoot: tmpDir,
        });
        const result = await mw.beforeModel(0, 0);

        expect(result.contextFiles).toContain('AGENTS.md');
        expect(result.systemPrompt).toContain(agentsContent);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });

    it('returns warnings when token count exceeds threshold', async () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });
      const result = await mw.beforeModel(0, 180001);

      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings[0]).toContain('token');
    });

    it('returns warnings when step count exceeds threshold', async () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });
      const result = await mw.beforeModel(26, 0);

      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings[0]).toContain('step');
    });
  });

  describe('buildFileTreeSummary', () => {
    it('returns a tree string', async () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });
      const tree = await mw.buildFileTreeSummary();

      expect(tree).toBeTruthy();
      expect(tree).toContain('index.ts');
      expect(tree).toContain('app.ts');
      expect(tree).toContain('package.json');
    });

    it('normalizes path separators for cross-platform compatibility', async () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });
      const tree = await mw.buildFileTreeSummary();

      // Should use forward slashes, not backslashes
      expect(tree).not.toContain('\\');
    });
  });

  describe('shouldSummarize', () => {
    it('returns false when stepCount <= 25 and tokenCount <= 90%', () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });

      const result = mw.shouldSummarize(25, 180000); // 180000 / 200000 = 90%
      expect(result).toBe(false);

      const result2 = mw.shouldSummarize(10, 100000);
      expect(result2).toBe(false);
    });

    it('returns true when stepCount > 25', () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });

      const result = mw.shouldSummarize(26, 0);
      expect(result).toBe(true);
    });

    it('returns true when tokenCount > 90% of max (180001 vs 200000)', () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });

      const result = mw.shouldSummarize(10, 180001);
      expect(result).toBe(true);
    });

    it('returns true when tokenCount >= maxTokens', () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });

      const result = mw.shouldSummarize(10, 200000);
      expect(result).toBe(true);
    });

    it('uses custom maxSteps/maxTokens from config when provided', () => {
      const mw = new ContextMiddleware({
        fileIndexer,
        workspaceRoot,
        maxSteps: 10,
        maxTokens: 10000,
      });

      // With custom maxSteps=10, stepCount=11 should trigger
      expect(mw.shouldSummarize(11, 0)).toBe(true);

      // With custom maxSteps=10, stepCount=9 and tokenCount=9000 (90%) should not trigger
      expect(mw.shouldSummarize(9, 9000)).toBe(false);

      // With custom maxTokens=10000, tokenCount=9001 should trigger (90.01% > 90%)
      expect(mw.shouldSummarize(5, 9001)).toBe(true);
    });

    it('uses default thresholds from constants when not in config', () => {
      const mw = new ContextMiddleware({ fileIndexer, workspaceRoot });

      // Default MAX_STEPS=25
      expect(mw.shouldSummarize(25, 0)).toBe(false);

      // Default TOKEN_WARN_THRESHOLD=0.9, MAX_TOKENS=200000
      // 180000 / 200000 = 90% = threshold, so not exceeded (strictly >)
      expect(mw.shouldSummarize(10, 180000)).toBe(false);
    });
  });

  describe('configuration', () => {
    it('accepts custom tokenWarnThreshold', () => {
      const mw = new ContextMiddleware({
        fileIndexer,
        workspaceRoot,
        tokenWarnThreshold: 0.5,
        maxTokens: 10000,
      });

      // With tokenWarnThreshold=0.5, tokens=5001 > 5000 should trigger
      expect(mw.shouldSummarize(1, 5001)).toBe(true);
      // tokens=5000 should not trigger (equal to threshold)
      expect(mw.shouldSummarize(1, 5000)).toBe(false);
    });
  });
});
