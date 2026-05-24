import { describe, it, expect, vi } from 'vitest';
import { createGlobTool } from '@/tools/search/glob-tool';
import { FileIndexer } from '@/context/file-indexer';
import type { GlobInput } from '@/tools/types';

function createMockReaddir(...dirEntries: Array<Array<{ name: string; isDirectory(): boolean; isFile(): boolean }>>) {
  const mock = vi.fn();
  for (const entries of dirEntries) {
    mock.mockResolvedValueOnce(entries);
  }
  return mock;
}

function createMockDirent(name: string, isDirectory: boolean) {
  return {
    name,
    isDirectory: () => isDirectory,
    isFile: () => !isDirectory,
  };
}

describe('globTool', () => {
  describe('definition', () => {
    it('should have name "glob"', () => {
      const fileIndexer = new FileIndexer();
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/workspace' });

      expect(tool.name).toBe('glob');
    });

    it('should have mode "both"', () => {
      const fileIndexer = new FileIndexer();
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/workspace' });

      expect(tool.mode).toBe('both');
    });

    it('should have a non-empty description', () => {
      const fileIndexer = new FileIndexer();
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/workspace' });

      expect(tool.description).toBeTruthy();
      expect(typeof tool.description).toBe('string');
    });

    it('should have schema with pattern as required', () => {
      const fileIndexer = new FileIndexer();
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/workspace' });

      expect(tool.schema.required).toContain('pattern');
    });

    it('should have schema parameters for pattern, path, ignoreGitignore', () => {
      const fileIndexer = new FileIndexer();
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/workspace' });

      expect(tool.schema.parameters).toHaveProperty('pattern');
      expect(tool.schema.parameters).toHaveProperty('path');
      expect(tool.schema.parameters).toHaveProperty('ignoreGitignore');
    });
  });

  describe('execute()', () => {
    it('should return GlobOutput from FileIndexer.glob()', async () => {
      const readdirMock = createMockReaddir(
        [createMockDirent('index.ts', false), createMockDirent('utils.ts', false)],
      );
      const fileIndexer = new FileIndexer({ readdir: readdirMock as any });
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/project' });

      const output = await tool.execute({ pattern: '*.ts', path: '/project' });

      expect(output.files).toBeInstanceOf(Array);
      expect(output.count).toBe(output.files.length);
      expect(typeof output.elapsed).toBe('number');
      expect(output.elapsed).toBeGreaterThanOrEqual(0);
    });

    it('should use workspaceRoot as default path', async () => {
      const readdirMock = createMockReaddir(
        [createMockDirent('app.ts', false)],
      );
      const fileIndexer = new FileIndexer({ readdir: readdirMock as any });
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/my/workspace' });

      const output = await tool.execute({ pattern: '*.ts' });

      expect(output.files).toContain('/my/workspace/app.ts');
    });

    it('should use explicit path when provided', async () => {
      const readdirMock = createMockReaddir(
        [createMockDirent('main.ts', false)],
      );
      const fileIndexer = new FileIndexer({ readdir: readdirMock as any });
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/my/workspace' });

      const output = await tool.execute({ pattern: '*.ts', path: '/custom/path' });

      expect(output.files).toContain('/custom/path/main.ts');
    });

    it('should throw ToolError when pattern is empty', async () => {
      const fileIndexer = new FileIndexer();
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/workspace' });

      await expect(
        tool.execute({ pattern: '' } as GlobInput),
      ).rejects.toThrow('pattern is required');
    });

    it('should throw ToolError when pattern is whitespace only', async () => {
      const fileIndexer = new FileIndexer();
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/workspace' });

      await expect(
        tool.execute({ pattern: '   ' } as GlobInput),
      ).rejects.toThrow('pattern is required');
    });

    it('should handle empty results gracefully', async () => {
      const readdirMock = createMockReaddir([]);
      const fileIndexer = new FileIndexer({ readdir: readdirMock as any });
      const tool = createGlobTool({ fileIndexer, workspaceRoot: '/empty' });

      const output = await tool.execute({ pattern: '*.ts' });

      expect(output.files).toEqual([]);
      expect(output.count).toBe(0);
    });
  });
});
