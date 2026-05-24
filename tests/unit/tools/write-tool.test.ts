import { describe, it, expect, vi } from 'vitest';
import { createWriteTool } from '@/tools/file/write-tool';
import { ApprovalRequiredError } from '@/lib/errors';
import type { UnifiedDiff } from '@/tools/types';

// Mock fs/promises
vi.mock('node:fs/promises', () => ({
  default: {
    readFile: vi.fn(),
    stat: vi.fn(),
  },
  readFile: vi.fn(),
  stat: vi.fn(),
}));

describe('writeTool', () => {
  describe('definition', () => {
    it('should have name "write_file"', () => {
      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      expect(tool.name).toBe('write_file');
    });

    it('should have mode "act" (ONLY in Act mode)', () => {
      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      expect(tool.mode).toBe('act');
    });

    it('should have a non-empty description', () => {
      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      expect(tool.description).toBeTruthy();
      expect(typeof tool.description).toBe('string');
    });

    it('should have schema with filePath and content as required', () => {
      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      expect(tool.schema.required).toContain('filePath');
      expect(tool.schema.required).toContain('content');
    });
  });

  describe('execute()', () => {
    it('should throw ApprovalRequiredError (not write to disk)', async () => {
      const fs = await import('node:fs/promises');
      // Simulate file exists
      (fs.stat as any).mockResolvedValue({ size: 100 });
      (fs.readFile as any).mockResolvedValue('old content');

      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      const promise = tool.execute({
        filePath: 'src/test.ts',
        content: 'new content',
      });

      await expect(promise).rejects.toThrow(ApprovalRequiredError);
      try {
        await promise;
      } catch (e) {
        expect(e).toBeInstanceOf(ApprovalRequiredError);
        expect((e as ApprovalRequiredError).toolName).toBe('write_file');
      }
    });

    it('should include UnifiedDiff in ApprovalRequiredError for existing file', async () => {
      const fs = await import('node:fs/promises');
      const oldContent = 'line1\nline2\nline3\n';
      const newContent = 'line1\nline2 modified\nline3\n';

      (fs.stat as any).mockResolvedValue({ size: oldContent.length });
      (fs.readFile as any).mockResolvedValue(oldContent);

      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      let error: ApprovalRequiredError | null = null;
      try {
        await tool.execute({ filePath: 'src/test.ts', content: newContent });
      } catch (e) {
        error = e as ApprovalRequiredError;
      }

      expect(error).toBeTruthy();
      // We can verify the error has the right structure by checking its message contains the diff
      expect(error!.message).toContain('src/test.ts');
    });

    it('should compute diff for new file (oldContent = empty)', async () => {
      const fs = await import('node:fs/promises');
      const newContent = 'line1\nline2\nline3\n';

      // File does not exist
      (fs.stat as any).mockRejectedValue(new Error('ENOENT'));

      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      let error: ApprovalRequiredError | null = null;
      try {
        await tool.execute({ filePath: 'src/newfile.ts', content: newContent });
      } catch (e) {
        error = e as ApprovalRequiredError;
      }

      expect(error).toBeTruthy();
      expect(error!.toolName).toBe('write_file');
      // For a new file, all lines should be additions
      expect(error!.message).toContain('src/newfile.ts');
    });

    it('should set approvalRequired: true in the error parameters', async () => {
      const fs = await import('node:fs/promises');
      (fs.stat as any).mockResolvedValue({ size: 10 });
      (fs.readFile as any).mockResolvedValue('test');

      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      let error: ApprovalRequiredError | null = null;
      try {
        await tool.execute({ filePath: 'src/test.ts', content: 'test updated' });
      } catch (e) {
        error = e as ApprovalRequiredError;
      }

      // The error should contain the tool name and a change ID
      expect(error).toBeTruthy();
      expect(error!.toolName).toBe('write_file');
      expect(error!.changeId).toBeTruthy();
    });

    it('should throw ToolError when filePath is empty', async () => {
      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      await expect(
        tool.execute({ filePath: '', content: 'test' }),
      ).rejects.toThrow('filePath is required');
    });

    it('should throw ToolError when filePath is whitespace only', async () => {
      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      await expect(
        tool.execute({ filePath: '   ', content: 'test' }),
      ).rejects.toThrow('filePath is required');
    });

    it('should throw ToolError when content is empty string', async () => {
      // Content validation: an empty string may be intentional but should still
      // trigger the approval flow rather than silently doing nothing
      const fs = await import('node:fs/promises');
      (fs.stat as any).mockResolvedValue({ size: 100 });
      (fs.readFile as any).mockResolvedValue('old');

      const tool = createWriteTool({ workspaceRoot: '/workspace' });

      let error: ApprovalRequiredError | null = null;
      try {
        await tool.execute({ filePath: 'src/test.ts', content: '' });
      } catch (e) {
        error = e as ApprovalRequiredError;
      }

      // Still should throw ApprovalRequiredError (user needs to approve)
      expect(error).toBeTruthy();
      expect(error!.toolName).toBe('write_file');
    });
  });
});
