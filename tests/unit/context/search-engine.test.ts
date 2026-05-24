import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SearchEngine } from '@/context/search-engine';
import type { GrepMatch } from '@/context/search-engine';

// Mock ripgrep spawner that returns Fake results
function createMockRipgrepSpawner(matches: GrepMatch[] = []) {
  return vi.fn().mockResolvedValue(matches);
}

function createFakeMatch(overrides: Partial<GrepMatch> = {}): GrepMatch {
  return {
    file: 'src/index.ts',
    line: 1,
    column: 1,
    content: 'const x = 1;',
    matchStart: 0,
    matchEnd: 5,
    ...overrides,
  };
}

describe('SearchEngine', () => {
  describe('grep()', () => {
    // ─── Input validation ────────────────────────────────────────
    it('should validate GrepInput: pattern is required', async () => {
      const mockSpawner = createMockRipgrepSpawner();
      const engine = new SearchEngine(mockSpawner);

      await expect(
        engine.grep({ pattern: '', path: '.' }),
      ).rejects.toThrow('pattern is required');
    });

    it('should validate GrepInput: empty whitespace pattern is rejected', async () => {
      const mockSpawner = createMockRipgrepSpawner();
      const engine = new SearchEngine(mockSpawner);

      await expect(
        engine.grep({ pattern: '   ' }),
      ).rejects.toThrow('pattern is required');
    });

    // ─── Output structure ─────────────────────────────────────────
    it('should return GrepOutput with matches, totalCount, truncated, elapsed', async () => {
      const matches = [createFakeMatch()];
      const mockSpawner = createMockRipgrepSpawner(matches);
      const engine = new SearchEngine(mockSpawner);

      const output = await engine.grep({ pattern: 'const' });

      expect(output).toHaveProperty('matches');
      expect(output).toHaveProperty('totalCount');
      expect(output).toHaveProperty('truncated');
      expect(output).toHaveProperty('elapsed');
      expect(Array.isArray(output.matches)).toBe(true);
      expect(typeof output.totalCount).toBe('number');
      expect(typeof output.truncated).toBe('boolean');
      expect(typeof output.elapsed).toBe('number');
      expect(output.elapsed).toBeGreaterThanOrEqual(0);
    });

    it('should pass matches through from ripgrep spawner', async () => {
      const matches = [
        createFakeMatch({ file: 'src/a.ts', line: 10, content: 'function foo()' }),
        createFakeMatch({ file: 'src/b.ts', line: 42, content: 'const bar = foo()' }),
      ];
      const mockSpawner = createMockRipgrepSpawner(matches);
      const engine = new SearchEngine(mockSpawner);

      const output = await engine.grep({ pattern: 'foo' });

      expect(output.matches).toEqual(matches);
      expect(output.totalCount).toBe(2);
    });

    // ─── Result truncation ───────────────────────────────────────
    it('should truncate results when more than 500 matches', async () => {
      const matches: GrepMatch[] = Array.from({ length: 600 }, (_, i) =>
        createFakeMatch({ file: `src/file-${i}.ts`, line: i + 1 }),
      );
      const mockSpawner = createMockRipgrepSpawner(matches);
      const engine = new SearchEngine(mockSpawner);

      const output = await engine.grep({ pattern: 'test' });

      expect(output.matches).toHaveLength(500);
      expect(output.totalCount).toBe(600);
      expect(output.truncated).toBe(true);
    });

    it('should not truncate when exactly 500 results', async () => {
      const matches: GrepMatch[] = Array.from({ length: 500 }, (_, i) =>
        createFakeMatch({ file: `src/file-${i}.ts`, line: i + 1 }),
      );
      const mockSpawner = createMockRipgrepSpawner(matches);
      const engine = new SearchEngine(mockSpawner);

      const output = await engine.grep({ pattern: 'test' });

      expect(output.matches).toHaveLength(500);
      expect(output.truncated).toBe(false);
    });

    it('should not truncate when fewer than 500 results', async () => {
      const matches: GrepMatch[] = Array.from({ length: 50 }, (_, i) =>
        createFakeMatch({ file: `src/file-${i}.ts`, line: i + 1 }),
      );
      const mockSpawner = createMockRipgrepSpawner(matches);
      const engine = new SearchEngine(mockSpawner);

      const output = await engine.grep({ pattern: 'test' });

      expect(output.matches).toHaveLength(50);
      expect(output.truncated).toBe(false);
    });

    // ─── Default maxResults ──────────────────────────────────────
    it('should default maxResults to 500', async () => {
      const mockSpawner = createMockRipgrepSpawner([]);
      const engine = new SearchEngine(mockSpawner);

      await engine.grep({ pattern: 'test' });

      // Verify the spawner was called with maxResults default
      expect(mockSpawner).toHaveBeenCalledWith(
        expect.objectContaining({ maxResults: 500 }),
      );
    });

    it('should pass maxResults through to spawner', async () => {
      const mockSpawner = createMockRipgrepSpawner([]);
      const engine = new SearchEngine(mockSpawner);

      await engine.grep({ pattern: 'test', maxResults: 100 });

      expect(mockSpawner).toHaveBeenCalledWith(
        expect.objectContaining({ maxResults: 100 }),
      );
    });

    // ─── Binary file detection ────────────────────────────────────
    it('should detect binary files by checking for null bytes in content', async () => {
      // Simulate a ripgrep match from a binary file
      const binaryMatch = createFakeMatch({
        file: 'app.exe',
        content: 'MZ\x00\x00some text',
      });
      const normalMatch = createFakeMatch({ file: 'src/index.ts' });
      const mockSpawner = createMockRipgrepSpawner([binaryMatch, normalMatch]);
      const engine = new SearchEngine(mockSpawner);

      const output = await engine.grep({ pattern: 'text' });

      // Binary file results should be filtered out
      expect(output.matches).toHaveLength(1);
      expect(output.matches[0].file).toBe('src/index.ts');
      expect(output.totalCount).toBe(1);
    });

    // ─── Timing ───────────────────────────────────────────────────
    it('should measure elapsed time', async () => {
      const mockSpawner = vi.fn().mockImplementation(async () => {
        // Small delay to ensure measurable elapsed time
        return new Promise((resolve) => setTimeout(() => resolve([createFakeMatch()]), 5));
      });
      const engine = new SearchEngine(mockSpawner);

      const output = await engine.grep({ pattern: 'test' });

      expect(output.elapsed).toBeGreaterThan(0);
    });

    // ─── Pass-through of options ─────────────────────────────────
    it('should pass path and glob options to spawner', async () => {
      const mockSpawner = createMockRipgrepSpawner([]);
      const engine = new SearchEngine(mockSpawner);

      await engine.grep({ pattern: 'test', path: './src', glob: '*.ts' });

      expect(mockSpawner).toHaveBeenCalledWith(
        expect.objectContaining({
          pattern: 'test',
          path: './src',
          glob: '*.ts',
        }),
      );
    });

    // ─── Error propagation ───────────────────────────────────────
    it('should wrap spawner errors and rethrow', async () => {
      const mockSpawner = vi.fn().mockRejectedValue(new Error('rg: command not found'));
      const engine = new SearchEngine(mockSpawner);

      await expect(engine.grep({ pattern: 'test' })).rejects.toThrow();
    });
  });
});
