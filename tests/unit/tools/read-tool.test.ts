import { describe, it, expect, vi } from 'vitest';
import { createReadTool } from '@/tools/search/read-tool';
import type { ReadInput } from '@/tools/types';

// Mock fs/promises
vi.mock('node:fs/promises', () => ({
  default: {
    readFile: vi.fn(),
    stat: vi.fn(),
  },
  readFile: vi.fn(),
  stat: vi.fn(),
}));

describe('readTool', () => {
  describe('definition', () => {
    it('should have name "read"', () => {
      const tool = createReadTool({ workspaceRoot: '/workspace' });

      expect(tool.name).toBe('read');
    });

    it('should have mode "both"', () => {
      const tool = createReadTool({ workspaceRoot: '/workspace' });

      expect(tool.mode).toBe('both');
    });

    it('should have a non-empty description', () => {
      const tool = createReadTool({ workspaceRoot: '/workspace' });

      expect(tool.description).toBeTruthy();
      expect(typeof tool.description).toBe('string');
    });

    it('should have schema with filePath as required', () => {
      const tool = createReadTool({ workspaceRoot: '/workspace' });

      expect(tool.schema.required).toContain('filePath');
    });

    it('should have schema parameters for filePath, offset, limit', () => {
      const tool = createReadTool({ workspaceRoot: '/workspace' });

      expect(tool.schema.parameters).toHaveProperty('filePath');
      expect(tool.schema.parameters).toHaveProperty('offset');
      expect(tool.schema.parameters).toHaveProperty('limit');
    });
  });

  describe('execute()', () => {
    it('should read file content and return ReadOutput', async () => {
      const fs = await import('node:fs/promises');
      const fileContent = 'line1\nline2\nline3\nline4\nline5\n';
      (fs.stat as any).mockResolvedValue({ size: fileContent.length });
      (fs.readFile as any).mockResolvedValue(fileContent);

      const tool = createReadTool({ workspaceRoot: '/workspace' });

      const output = await tool.execute({ filePath: 'src/index.ts' });

      expect(output.content).toBe(fileContent);
      expect(output.totalLines).toBe(5);
      expect(output.startLine).toBe(1);
      expect(output.endLine).toBe(5);
      expect(output.truncated).toBe(false);
      expect(output.byteSize).toBe(fileContent.length);
    });

    it('should apply offset correctly (0-based offset to 1-based startLine)', async () => {
      const fs = await import('node:fs/promises');
      const fileContent = 'line1\nline2\nline3\nline4\nline5\n';
      (fs.stat as any).mockResolvedValue({ size: fileContent.length });
      (fs.readFile as any).mockResolvedValue(fileContent);

      const tool = createReadTool({ workspaceRoot: '/workspace' });

      const output = await tool.execute({ filePath: 'src/index.ts', offset: 2 });

      // offset 2 = skip first 2 lines, start from line 3
      expect(output.content).toBe('line3\nline4\nline5\n');
      expect(output.totalLines).toBe(5);
      expect(output.startLine).toBe(3); // 0-based offset 2 → 1-based startLine 3
      expect(output.endLine).toBe(5);
      expect(output.truncated).toBe(false);
    });

    it('should apply limit correctly', async () => {
      const fs = await import('node:fs/promises');
      const fileContent = 'line1\nline2\nline3\nline4\nline5\n';
      (fs.stat as any).mockResolvedValue({ size: fileContent.length });
      (fs.readFile as any).mockResolvedValue(fileContent);

      const tool = createReadTool({ workspaceRoot: '/workspace' });

      const output = await tool.execute({ filePath: 'src/index.ts', limit: 2 });

      expect(output.content).toBe('line1\nline2\n');
      expect(output.totalLines).toBe(5);
      expect(output.startLine).toBe(1);
      expect(output.endLine).toBe(2);
      expect(output.truncated).toBe(true);
    });

    it('should apply both offset and limit', async () => {
      const fs = await import('node:fs/promises');
      const fileContent = 'line1\nline2\nline3\nline4\nline5\n';
      (fs.stat as any).mockResolvedValue({ size: fileContent.length });
      (fs.readFile as any).mockResolvedValue(fileContent);

      const tool = createReadTool({ workspaceRoot: '/workspace' });

      const output = await tool.execute({ filePath: 'src/index.ts', offset: 1, limit: 2 });

      // skip line1, read 2 lines: line2, line3
      expect(output.content).toBe('line2\nline3\n');
      expect(output.totalLines).toBe(5);
      expect(output.startLine).toBe(2);
      expect(output.endLine).toBe(3);
      expect(output.truncated).toBe(true);
    });

    it('should throw ToolError when filePath is empty', async () => {
      const tool = createReadTool({ workspaceRoot: '/workspace' });

      await expect(
        tool.execute({ filePath: '' } as ReadInput),
      ).rejects.toThrow('filePath is required');
    });

    it('should throw ToolError when filePath contains only whitespace', async () => {
      const tool = createReadTool({ workspaceRoot: '/workspace' });

      await expect(
        tool.execute({ filePath: '   ' } as ReadInput),
      ).rejects.toThrow('filePath is required');
    });

    it('should resolve filePath relative to workspaceRoot', async () => {
      const fs = await import('node:fs/promises');
      (fs.stat as any).mockResolvedValue({ size: 10 });
      (fs.readFile as any).mockResolvedValue('test');

      const tool = createReadTool({ workspaceRoot: '/workspace' });

      await tool.execute({ filePath: 'src/index.ts' });

      // Should resolve the path relative to workspaceRoot
      const readFilePath: string = (fs.readFile as any).mock.calls[0][0];
      // Normalize path separators for cross-platform comparison
      const normalized = readFilePath.replace(/\\/g, '/');
      expect(normalized).toContain('src/index.ts');
    });
  });
});
