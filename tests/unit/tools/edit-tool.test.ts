import { describe, it, expect, vi } from 'vitest';
import { createEditTool } from '@/tools/file/edit-tool';
import { ApprovalRequiredError } from '@/lib/errors';

// Mock fs/promises
vi.mock('node:fs/promises', () => ({
  default: {
    readFile: vi.fn(),
    stat: vi.fn(),
  },
  readFile: vi.fn(),
  stat: vi.fn(),
}));

describe('editTool', () => {
  describe('definition', () => {
    it('should have name "edit_file"', () => {
      const tool = createEditTool({ workspaceRoot: '/workspace' });

      expect(tool.name).toBe('edit_file');
    });

    it('should have mode "act" (ONLY in Act mode)', () => {
      const tool = createEditTool({ workspaceRoot: '/workspace' });

      expect(tool.mode).toBe('act');
    });

    it('should have a non-empty description', () => {
      const tool = createEditTool({ workspaceRoot: '/workspace' });

      expect(tool.description).toBeTruthy();
      expect(typeof tool.description).toBe('string');
    });

    it('should have schema with filePath, oldString, newString as required', () => {
      const tool = createEditTool({ workspaceRoot: '/workspace' });

      expect(tool.schema.required).toContain('filePath');
      expect(tool.schema.required).toContain('oldString');
      expect(tool.schema.required).toContain('newString');
    });
  });

  describe('execute()', () => {
    it('should throw ApprovalRequiredError (not write to disk)', async () => {
      const fs = await import('node:fs/promises');
      (fs.stat as any).mockResolvedValue({ size: 100 });
      (fs.readFile as any).mockResolvedValue('hello world');

      const tool = createEditTool({ workspaceRoot: '/workspace' });

      const promise = tool.execute({
        filePath: 'src/test.ts',
        oldString: 'world',
        newString: 'earth',
      });

      await expect(promise).rejects.toThrow(ApprovalRequiredError);
      try {
        await promise;
      } catch (e) {
        expect(e).toBeInstanceOf(ApprovalRequiredError);
        expect((e as ApprovalRequiredError).toolName).toBe('edit_file');
      }
    });

    it('should replace oldString with newString and compute diff', async () => {
      const fs = await import('node:fs/promises');
      const oldContent = 'hello world\nfoo bar\n';
      (fs.stat as any).mockResolvedValue({ size: oldContent.length });
      (fs.readFile as any).mockResolvedValue(oldContent);

      const tool = createEditTool({ workspaceRoot: '/workspace' });

      let error: ApprovalRequiredError | null = null;
      try {
        await tool.execute({
          filePath: 'src/test.ts',
          oldString: 'world',
          newString: 'earth',
        });
      } catch (e) {
        error = e as ApprovalRequiredError;
      }

      expect(error).toBeTruthy();
      expect(error!.message).toContain('src/test.ts');
      // Should have a diff
      const diff = (error as any).diff;
      expect(diff).toBeDefined();
      expect(diff.oldContent).toBe(oldContent);
      expect(diff.newContent).toBe('hello earth\nfoo bar\n');
      expect(diff.addedLines).toBeGreaterThanOrEqual(0);
      expect(diff.removedLines).toBeGreaterThanOrEqual(0);
    });

    it('should report replaced count = 1 for single match', async () => {
      const fs = await import('node:fs/promises');
      const oldContent = 'hello world\n';
      (fs.stat as any).mockResolvedValue({ size: oldContent.length });
      (fs.readFile as any).mockResolvedValue(oldContent);

      const tool = createEditTool({ workspaceRoot: '/workspace' });

      let error: ApprovalRequiredError | null = null;
      try {
        await tool.execute({
          filePath: 'src/test.ts',
          oldString: 'world',
          newString: 'earth',
        });
      } catch (e) {
        error = e as ApprovalRequiredError;
      }

      // Check the output attached to the error
      const output = (error as any).output;
      expect(output).toBeDefined();
      expect(output.replaced).toBe(1);
    });

    it('should replace all occurrences when replaceAll is true', async () => {
      const fs = await import('node:fs/promises');
      const oldContent = 'foo bar foo baz foo\n';
      (fs.stat as any).mockResolvedValue({ size: oldContent.length });
      (fs.readFile as any).mockResolvedValue(oldContent);

      const tool = createEditTool({ workspaceRoot: '/workspace' });

      let error: ApprovalRequiredError | null = null;
      try {
        await tool.execute({
          filePath: 'src/test.ts',
          oldString: 'foo',
          newString: 'qux',
          replaceAll: true,
        });
      } catch (e) {
        error = e as ApprovalRequiredError;
      }

      const output = (error as any).output;
      expect(output.replaced).toBe(3);

      const diff = (error as any).diff;
      expect(diff.newContent).toBe('qux bar qux baz qux\n');
    });

    it('should throw ToolError when filePath is empty', async () => {
      const tool = createEditTool({ workspaceRoot: '/workspace' });

      await expect(
        tool.execute({ filePath: '', oldString: 'x', newString: 'y' }),
      ).rejects.toThrow('filePath is required');
    });

    it('should throw ToolError when file does not exist', async () => {
      const fs = await import('node:fs/promises');
      (fs.stat as any).mockRejectedValue(new Error('ENOENT'));

      const tool = createEditTool({ workspaceRoot: '/workspace' });

      await expect(
        tool.execute({
          filePath: 'nonexistent.ts',
          oldString: 'x',
          newString: 'y',
        }),
      ).rejects.toThrow('File not found');
    });

    it('should throw ToolError when oldString is not found in file', async () => {
      const fs = await import('node:fs/promises');
      (fs.stat as any).mockResolvedValue({ size: 100 });
      (fs.readFile as any).mockResolvedValue('completely different content');

      const tool = createEditTool({ workspaceRoot: '/workspace' });

      await expect(
        tool.execute({
          filePath: 'src/test.ts',
          oldString: 'notfound',
          newString: 'replacement',
        }),
      ).rejects.toThrow('not found');
    });
  });
});
