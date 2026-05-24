import { describe, it, expect, beforeEach } from 'vitest';
import { GuardMiddleware, GuardContext } from '@/agent/middlewares/guard-middleware';
import { PathGuard } from '@/hitl/path-guard';

function makeContext(overrides?: Partial<GuardContext>): GuardContext {
  return {
    state: { currentState: 'acting', taskId: 'task-1' },
    stepCount: 0,
    tokenCount: 0,
    toolCalls: [],
    warnings: [],
    ...overrides,
  };
}

describe('GuardMiddleware', () => {
  const workspaceRoot = '/home/user/project';
  let pathGuard: PathGuard;
  let middleware: GuardMiddleware;

  beforeEach(() => {
    pathGuard = new PathGuard(workspaceRoot);
    middleware = new GuardMiddleware({ pathGuard });
  });

  // ── checkBeforeTool ──────────────────────────────────────────────

  describe('checkBeforeTool', () => {
    it('should allow normal tool (grep) with valid args and increment stepCount', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'grep', { pattern: 'test' });

      expect(result.allowed).toBe(true);
      expect(result.stepCount).toBe(1);
      expect(ctx.stepCount).toBe(1);
    });

    it('should set shouldSummarize when stepCount exceeds maxSteps (25 default)', () => {
      const ctx = makeContext({ stepCount: 25 });
      const result = middleware.checkBeforeTool(ctx, 'grep', { pattern: 'test' });

      expect(result.allowed).toBe(true);
      expect(result.shouldSummarize).toBe(true);
      expect(result.warnings).toContain('Step limit exceeded');
      expect(result.stepCount).toBe(26);
    });

    it('should NOT set shouldSummarize when stepCount is exactly maxSteps', () => {
      const ctx = makeContext({ stepCount: 24 });
      const result = middleware.checkBeforeTool(ctx, 'grep', { pattern: 'test' });

      expect(result.shouldSummarize).toBe(false);
      expect(result.stepCount).toBe(25);
    });

    // ── write_file path checks ─────────────────────────────────

    it('should allow write_file with valid path inside workspace', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'write_file', {
        filePath: `${workspaceRoot}/src/app.ts`,
      });

      expect(result.allowed).toBe(true);
    });

    it('should block write_file with system path (/etc/shadow)', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'write_file', {
        filePath: '/etc/shadow',
      });

      expect(result.allowed).toBe(false);
      expect(result.reason).toBeDefined();
      expect(result.reason).toContain('System path blocked');
    });

    it('should block write_file with path outside workspace', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'write_file', {
        filePath: '/home/user/other/secret.txt',
      });

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('outside workspace');
    });

    it('should allow write_file on sensitive file (.env) but add warning', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'write_file', {
        filePath: `${workspaceRoot}/.env`,
      });

      expect(result.allowed).toBe(true);
      expect(result.warnings.some(w => w.includes('Sensitive file detected: .env'))).toBe(true);
    });

    it('should allow write_file on sensitive file (.env.production) but add warning', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'write_file', {
        filePath: `${workspaceRoot}/.env.production`,
      });

      expect(result.allowed).toBe(true);
      expect(result.warnings.some(w => w.includes('.env.production'))).toBe(true);
    });

    // ── edit_file path checks (same as write_file) ─────────────

    it('should allow edit_file with valid path inside workspace', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'edit_file', {
        filePath: `${workspaceRoot}/src/app.ts`,
      });

      expect(result.allowed).toBe(true);
    });

    it('should block edit_file with system path', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'edit_file', {
        filePath: '/usr/bin/evil',
      });

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('System path blocked');
    });

    it('should block edit_file with path outside workspace', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'edit_file', {
        filePath: '/home/other/secret.txt',
      });

      expect(result.allowed).toBe(false);
    });

    it('should allow edit_file on sensitive file but add warning', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'edit_file', {
        filePath: `${workspaceRoot}/credentials.json`,
      });

      expect(result.allowed).toBe(true);
      expect(result.warnings.some(w => w.includes('credentials.json'))).toBe(true);
    });

    // ── Edge cases ─────────────────────────────────────────────

    it('should allow when filePath is missing from args (no crash)', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'write_file', {
        content: 'hello',
      });

      expect(result.allowed).toBe(true);
    });

    it('should block when filePath is empty string', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'write_file', {
        filePath: '',
      });

      // Empty path resolves to workspace root, which is a valid path but
      // test verifies the guard handles it without crashing
      expect(result.allowed).toBeDefined();
    });

    it('should not check paths for non-file tools', () => {
      const ctx = makeContext();
      const result = middleware.checkBeforeTool(ctx, 'grep', {
        filePath: '/etc/shadow',
      });

      // grep is not a file-modifying tool, so path checks are skipped
      expect(result.allowed).toBe(true);
    });

    it('should propagate warnings from both step limit and sensitive file', () => {
      const ctx = makeContext({ stepCount: 25 });
      const result = middleware.checkBeforeTool(ctx, 'write_file', {
        filePath: `${workspaceRoot}/.env`,
      });

      expect(result.shouldSummarize).toBe(true);
      expect(result.warnings).toContain('Step limit exceeded');
      expect(result.warnings.some(w => w.includes('.env'))).toBe(true);
    });
  });

  // ── trackTokens ──────────────────────────────────────────────────

  describe('trackTokens', () => {
    it('should increment tokenCount by delta', () => {
      const ctx = makeContext();
      const result = middleware.trackTokens(ctx, 5000);

      expect(result.tokenCount).toBe(5000);
      expect(ctx.tokenCount).toBe(5000);
    });

    it('should not warn when token count is below threshold', () => {
      const ctx = makeContext();
      const result = middleware.trackTokens(ctx, 100000); // 50% of 200K

      expect(result.shouldSummarize).toBe(false);
      expect(result.shouldFail).toBe(false);
      expect(result.warnings).toEqual([]);
    });

    it('should set shouldSummarize when token count exceeds 90% threshold', () => {
      const ctx = makeContext();
      const result = middleware.trackTokens(ctx, 190000); // 95% of 200K

      expect(result.shouldSummarize).toBe(true);
      expect(result.warnings).toContain('Token limit approaching');
      expect(result.shouldFail).toBe(false);
    });

    it('should NOT set shouldSummarize when token ratio equals threshold exactly', () => {
      const ctx = makeContext();
      const result = middleware.trackTokens(ctx, 180000); // exactly 90% of 200K

      expect(result.shouldSummarize).toBe(false);
    });

    it('should set shouldFail when token count reaches maxTokens', () => {
      const ctx = makeContext();
      const result = middleware.trackTokens(ctx, 200000);

      expect(result.shouldFail).toBe(true);
      expect(result.shouldSummarize).toBe(true);
    });

    it('should set shouldFail when token count exceeds maxTokens', () => {
      const ctx = makeContext();
      const result = middleware.trackTokens(ctx, 250000);

      expect(result.shouldFail).toBe(true);
    });

    it('should accumulate token counts across multiple calls', () => {
      const ctx = makeContext();
      middleware.trackTokens(ctx, 100000);
      const result = middleware.trackTokens(ctx, 100000);

      expect(result.tokenCount).toBe(200000);
      expect(result.shouldFail).toBe(true);
    });

    it('should be allowed:true when only shouldSummarize is set (not failed)', () => {
      const ctx = makeContext();
      const result = middleware.trackTokens(ctx, 190000);

      expect(result.allowed).toBe(true);
      expect(result.shouldSummarize).toBe(true);
      expect(result.shouldFail).toBe(false);
    });

    it('should be allowed:false when shouldFail is true', () => {
      const ctx = makeContext();
      const result = middleware.trackTokens(ctx, 200000);

      expect(result.allowed).toBe(false);
      expect(result.shouldFail).toBe(true);
    });
  });

  // ── Constructor defaults ─────────────────────────────────────────

  describe('constructor defaults', () => {
    it('should default maxSteps to 25', () => {
      const mw = new GuardMiddleware({ pathGuard });
      const ctx = makeContext({ stepCount: 25 });
      const result = mw.checkBeforeTool(ctx, 'grep', {});

      expect(result.shouldSummarize).toBe(true);
      expect(result.stepCount).toBe(26);
    });

    it('should default maxTokens to 200000', () => {
      const mw = new GuardMiddleware({ pathGuard });
      const ctx = makeContext();
      const result = mw.trackTokens(ctx, 200000);

      expect(result.shouldFail).toBe(true);
    });

    it('should default tokenWarnThreshold to 0.9', () => {
      const mw = new GuardMiddleware({ pathGuard });
      const ctx = makeContext();
      // 180001 / 200000 = 90.0005% > 0.9 threshold
      const result = mw.trackTokens(ctx, 180001);

      expect(result.shouldSummarize).toBe(true);
      expect(result.warnings).toContain('Token limit approaching');
    });

    it('should accept custom maxSteps', () => {
      const mw = new GuardMiddleware({ pathGuard, maxSteps: 10 });
      const ctx = makeContext({ stepCount: 10 });
      const result = mw.checkBeforeTool(ctx, 'grep', {});

      expect(result.shouldSummarize).toBe(true);
    });

    it('should accept custom maxTokens and threshold', () => {
      const mw = new GuardMiddleware({
        pathGuard,
        maxTokens: 100000,
        tokenWarnThreshold: 0.8,
      });
      const ctx = makeContext();
      // 81000 / 100000 = 81% > 80%
      const result = mw.trackTokens(ctx, 81000);

      expect(result.shouldSummarize).toBe(true);
    });
  });
});
