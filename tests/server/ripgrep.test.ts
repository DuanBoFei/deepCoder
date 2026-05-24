/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { spawnRipgrep } from '@/server/ripgrep';
import type { GrepMatch } from '@/server/ripgrep';
import { EventEmitter } from 'node:events';

// Mock child_process with importOriginal to preserve 'default' export
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const viLocal = await import('vitest');
  return {
    ...actual,
    spawn: viLocal.vi.fn(),
  };
});

describe('spawnRipgrep', () => {
  let mockSpawnFn: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    const cp = await import('node:child_process');
    mockSpawnFn = cp.spawn as any;
  });

  describe('Interface contract', () => {
    it('should validate input has non-empty pattern', async () => {
      await expect(
        spawnRipgrep({ pattern: '' }),
      ).rejects.toThrow('pattern is required');
    });

    it('should reject whitespace-only pattern', async () => {
      await expect(
        spawnRipgrep({ pattern: '   ' }),
      ).rejects.toThrow('pattern is required');
    });
  });

  describe('GrepMatch type', () => {
    it('should have file, line, column, content, matchStart, matchEnd fields', () => {
      const match: GrepMatch = {
        file: 'src/index.ts',
        line: 42,
        column: 5,
        content: '  const answer = 42;',
        matchStart: 2,
        matchEnd: 7,
      };

      expect(match.file).toBe('src/index.ts');
      expect(match.line).toBe(42);
      expect(match.column).toBe(5);
      expect(match.content).toBe('  const answer = 42;');
      expect(match.matchStart).toBe(2);
      expect(match.matchEnd).toBe(7);
    });
  });

  describe('ripgrep not installed', () => {
    it('should throw when rg is not found', async () => {
      mockSpawnFn.mockImplementation(() => {
        throw Object.assign(
          new Error('spawn rg ENOENT'),
          { code: 'ENOENT' },
        );
      });

      await expect(
        spawnRipgrep({ pattern: 'test' }),
      ).rejects.toThrow();
    });
  });

  describe('output parsing', () => {
    it('should parse JSON lines from rg --json output', async () => {
      const mockStdout = new EventEmitter();
      const mockStderr = new EventEmitter();
      const mockChild = new EventEmitter();
      (mockChild as any).stdout = mockStdout;
      (mockChild as any).stderr = mockStderr;

      mockSpawnFn.mockReturnValue(mockChild);

      const resultPromise = spawnRipgrep({ pattern: 'function' });

      // Wait a tick for spawn to be called
      await new Promise((r) => setTimeout(r, 0));

      // Verify spawn was called with correct args
      expect(mockSpawnFn).toHaveBeenCalledTimes(1);
      const spawnArgs = mockSpawnFn.mock.calls[0];
      expect(spawnArgs[0]).toBe('rg');
      expect(spawnArgs[1]).toContain('--json');
      expect(spawnArgs[1]).toContain('--path-separator');
      expect(spawnArgs[1]).toContain('/');
      expect(spawnArgs[1]).toContain('function');

      // Simulate stdout data
      mockStdout.emit('data', Buffer.from(JSON.stringify({
        type: 'match',
        data: {
          path: { text: 'src/index.ts' },
          lines: { text: 'function hello() {\n' },
          line_number: 1,
          submatches: [
            { match: { text: 'function' }, start: 0, end: 8 },
          ],
        },
      }) + '\n'));

      // Simulate process close
      mockChild.emit('close', 0);

      const result = await resultPromise;
      expect(result).toHaveLength(1);
      expect(result[0].file).toBe('src/index.ts');
      expect(result[0].line).toBe(1);
      expect(result[0].matchStart).toBe(0);
      expect(result[0].matchEnd).toBe(8);
    });
  });

  describe('spawn argument construction', () => {
    it('should include --max-count in args when maxResults is provided', async () => {
      const mockStdout = new EventEmitter();
      const mockStderr = new EventEmitter();
      const mockChild = new EventEmitter();
      (mockChild as any).stdout = mockStdout;
      (mockChild as any).stderr = mockStderr;

      mockSpawnFn.mockReturnValue(mockChild);

      const promise = spawnRipgrep({ pattern: 'test', maxResults: 100 });
      mockChild.emit('close', 0);
      await promise;

      expect(mockSpawnFn).toHaveBeenCalled();
      const args = mockSpawnFn.mock.calls[0][1];
      expect(args).toContain('--max-count');
      const idx = args.indexOf('--max-count');
      expect(args[idx + 1]).toBe('100');
    });

    it('should include --glob in args when glob filter is provided', async () => {
      const mockStdout = new EventEmitter();
      const mockStderr = new EventEmitter();
      const mockChild = new EventEmitter();
      (mockChild as any).stdout = mockStdout;
      (mockChild as any).stderr = mockStderr;

      mockSpawnFn.mockReturnValue(mockChild);

      const promise = spawnRipgrep({ pattern: 'test', glob: '*.ts' });
      mockChild.emit('close', 0);
      await promise;

      expect(mockSpawnFn).toHaveBeenCalled();
      const args = mockSpawnFn.mock.calls[0][1];
      expect(args).toContain('--glob');
      const idx = args.indexOf('--glob');
      expect(args[idx + 1]).toBe('*.ts');
    });

    it('should include -i flag when caseSensitive is false', async () => {
      const mockStdout = new EventEmitter();
      const mockStderr = new EventEmitter();
      const mockChild = new EventEmitter();
      (mockChild as any).stdout = mockStdout;
      (mockChild as any).stderr = mockStderr;

      mockSpawnFn.mockReturnValue(mockChild);

      // default: caseSensitive undefined → no -i
      const p1 = spawnRipgrep({ pattern: 'test' });
      mockChild.emit('close', 0);
      await p1;
      const args1 = mockSpawnFn.mock.calls[0][1];
      expect(args1).not.toContain('-i');

      mockSpawnFn.mockClear();

      // caseSensitive: false → should have -i
      const p2 = spawnRipgrep({ pattern: 'test', caseSensitive: false });
      mockChild.emit('close', 0);
      await p2;
      const args2 = mockSpawnFn.mock.calls[0][1];
      expect(args2).toContain('-i');
    });
  });
});
