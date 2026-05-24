import { describe, it, expect, vi } from 'vitest';
import { ToolRegistry } from '@/tools/tool-registry';
import { SearchEngine } from '@/context/search-engine';
import { FileIndexer } from '@/context/file-indexer';
import type { ToolDefinition } from '@/tools/types';

describe('ToolRegistry', () => {
  function createDeps() {
    const searchEngine = new SearchEngine(vi.fn().mockResolvedValue([]));
    const fileIndexer = new FileIndexer();
    return { searchEngine, fileIndexer, workspaceRoot: '/workspace' };
  }

  describe('constructor', () => {
    it('should create an instance with valid dependencies', () => {
      const deps = createDeps();
      const registry = new ToolRegistry(deps);

      expect(registry).toBeInstanceOf(ToolRegistry);
    });
  });

  describe('planTools()', () => {
    it('should return exactly 3 tools', () => {
      const registry = new ToolRegistry(createDeps());
      const tools = registry.planTools();

      expect(tools).toHaveLength(3);
    });

    it('should contain grep, glob, and read tools', () => {
      const registry = new ToolRegistry(createDeps());
      const tools = registry.planTools();

      const names = tools.map((t: ToolDefinition) => t.name);
      expect(names).toContain('grep');
      expect(names).toContain('glob');
      expect(names).toContain('read');
    });

    it('should NOT contain write or edit tools', () => {
      const registry = new ToolRegistry(createDeps());
      const tools = registry.planTools();

      const names = tools.map((t: ToolDefinition) => t.name);
      expect(names).not.toContain('write_file');
      expect(names).not.toContain('edit_file');
    });

    it('should have all tools with mode "plan" or "both"', () => {
      const registry = new ToolRegistry(createDeps());
      const tools = registry.planTools();

      for (const tool of tools) {
        expect(['plan', 'both']).toContain(tool.mode);
      }
    });

    it('should have unique tool names', () => {
      const registry = new ToolRegistry(createDeps());
      const tools = registry.planTools();

      const names = tools.map((t: ToolDefinition) => t.name);
      const uniqueNames = new Set(names);
      expect(uniqueNames.size).toBe(names.length);
    });
  });

  describe('actTools()', () => {
    it('should return exactly 5 tools', () => {
      const registry = new ToolRegistry(createDeps());
      const tools = registry.actTools();

      expect(tools).toHaveLength(5);
    });

    it('should contain grep, glob, read, write_file, and edit_file tools', () => {
      const registry = new ToolRegistry(createDeps());
      const tools = registry.actTools();

      const names = tools.map((t: ToolDefinition) => t.name);
      expect(names).toContain('grep');
      expect(names).toContain('glob');
      expect(names).toContain('read');
      expect(names).toContain('write_file');
      expect(names).toContain('edit_file');
    });

    it('should include all planTools plus write and edit', () => {
      const registry = new ToolRegistry(createDeps());
      const plan = registry.planTools();
      const act = registry.actTools();

      // All plan tools should be in act tools
      const planNames = plan.map((t: ToolDefinition) => t.name);
      const actNames = act.map((t: ToolDefinition) => t.name);

      for (const name of planNames) {
        expect(actNames).toContain(name);
      }

      // Act should have 2 more tools than plan
      expect(act.length).toBe(plan.length + 2);
    });

    it('should have write and edit tools with mode "act"', () => {
      const registry = new ToolRegistry(createDeps());
      const tools = registry.actTools();

      const writeTool = tools.find((t: ToolDefinition) => t.name === 'write_file');
      const editTool = tools.find((t: ToolDefinition) => t.name === 'edit_file');

      expect(writeTool).toBeDefined();
      expect(editTool).toBeDefined();
      expect(writeTool!.mode).toBe('act');
      expect(editTool!.mode).toBe('act');
    });

    it('should have unique tool names', () => {
      const registry = new ToolRegistry(createDeps());
      const tools = registry.actTools();

      const names = tools.map((t: ToolDefinition) => t.name);
      const uniqueNames = new Set(names);
      expect(uniqueNames.size).toBe(names.length);
    });
  });

  describe('tool wiring', () => {
    it('should wire SearchEngine to grep tool', async () => {
      const deps = createDeps();
      // Spy on SearchEngine.grep
      const grepSpy = vi.spyOn(deps.searchEngine, 'grep');
      const registry = new ToolRegistry(deps);

      const grepTool = registry.planTools().find((t) => t.name === 'grep')!;
      await grepTool.execute({ pattern: 'test' });

      expect(grepSpy).toHaveBeenCalled();
    });

    it('should wire FileIndexer to glob tool', async () => {
      const deps = createDeps();
      // Need to provide mock readdir to avoid actual filesystem access
      const mockReaddir = vi.fn().mockResolvedValue([]);
      const fileIndexer = new FileIndexer({ readdir: mockReaddir as any });
      const registry = new ToolRegistry({
        searchEngine: deps.searchEngine,
        fileIndexer,
        workspaceRoot: '/workspace',
      });

      const globTool = registry.planTools().find((t) => t.name === 'glob')!;
      // This should not throw since we provided a mock readdir
      await expect(globTool.execute({ pattern: '*.ts' })).resolves.toBeDefined();
    });
  });
});
