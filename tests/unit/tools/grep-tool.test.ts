import { describe, it, expect, vi } from 'vitest';
import { createGrepTool } from '@/tools/search/grep-tool';
import { SearchEngine } from '@/context/search-engine';
import type { GrepMatch } from '@/context/search-engine';
import type { GrepInput, GrepOutput } from '@/tools/types';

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

function createSearchEngine(matches: GrepMatch[] = []) {
  const mockSpawner = vi.fn().mockResolvedValue(matches);
  return new SearchEngine(mockSpawner);
}

describe('grepTool', () => {
  describe('definition', () => {
    it('should have name "grep"', () => {
      const searchEngine = createSearchEngine();
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      expect(tool.name).toBe('grep');
    });

    it('should have mode "both"', () => {
      const searchEngine = createSearchEngine();
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      expect(tool.mode).toBe('both');
    });

    it('should have a non-empty description', () => {
      const searchEngine = createSearchEngine();
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      expect(tool.description).toBeTruthy();
      expect(typeof tool.description).toBe('string');
    });

    it('should have schema with pattern as required', () => {
      const searchEngine = createSearchEngine();
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      expect(tool.schema.required).toContain('pattern');
    });

    it('should have schema parameters for all fields', () => {
      const searchEngine = createSearchEngine();
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      expect(tool.schema.parameters).toHaveProperty('pattern');
      expect(tool.schema.parameters).toHaveProperty('path');
      expect(tool.schema.parameters).toHaveProperty('glob');
      expect(tool.schema.parameters).toHaveProperty('maxResults');
      expect(tool.schema.parameters).toHaveProperty('caseSensitive');
    });
  });

  describe('execute()', () => {
    it('should return GrepOutput from SearchEngine', async () => {
      const matches = [
        createFakeMatch({ file: 'src/a.ts', line: 10, content: 'function foo()' }),
        createFakeMatch({ file: 'src/b.ts', line: 42, content: 'const bar = foo()' }),
      ];
      const searchEngine = createSearchEngine(matches);
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      const output = await tool.execute({ pattern: 'foo' });

      expect(output.matches).toEqual(matches);
      expect(output.totalCount).toBe(2);
      expect(output.truncated).toBe(false);
      expect(typeof output.elapsed).toBe('number');
    });

    it('should throw ToolError when pattern is empty', async () => {
      const searchEngine = createSearchEngine();
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      await expect(
        tool.execute({ pattern: '', glob: '*.ts' } as GrepInput),
      ).rejects.toThrow('pattern is required');
    });

    it('should throw ToolError when pattern is whitespace only', async () => {
      const searchEngine = createSearchEngine();
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      await expect(
        tool.execute({ pattern: '   ' } as GrepInput),
      ).rejects.toThrow('pattern is required');
    });

    it('should use workspaceRoot as default path when not provided', async () => {
      const searchEngine = createSearchEngine([]);
      // Spy on the grep method to verify what it's called with
      const grepSpy = vi.spyOn(searchEngine, 'grep');
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/my/project' });

      await tool.execute({ pattern: 'test' });

      expect(grepSpy).toHaveBeenCalledWith(
        expect.objectContaining({ path: '/my/project' }),
      );
    });

    it('should pass explicit path to SearchEngine when provided', async () => {
      const searchEngine = createSearchEngine([]);
      const grepSpy = vi.spyOn(searchEngine, 'grep');
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      await tool.execute({ pattern: 'test', path: './src' });

      expect(grepSpy).toHaveBeenCalledWith(
        expect.objectContaining({ path: './src' }),
      );
    });

    it('should pass glob and maxResults to SearchEngine', async () => {
      const searchEngine = createSearchEngine([]);
      const grepSpy = vi.spyOn(searchEngine, 'grep');
      const tool = createGrepTool({ searchEngine, workspaceRoot: '/workspace' });

      await tool.execute({ pattern: 'test', glob: '*.ts', maxResults: 100 });

      expect(grepSpy).toHaveBeenCalledWith(
        expect.objectContaining({ glob: '*.ts', maxResults: 100 }),
      );
    });
  });
});
