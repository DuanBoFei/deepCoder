import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PlanningMiddleware } from '@/agent/middlewares/planning-middleware';
import type { PlanningContext } from '@/agent/middlewares/planning-middleware';
import type { ToolDefinition } from '@/tools/types';
import type { PlanStep } from '@/lib/types';

// ─── Mock tool data ─────────────────────────────────────────────────

function makeGrepTool(): ToolDefinition {
  return {
    name: 'grep',
    description: 'Search file contents with regex',
    schema: { parameters: { pattern: { type: 'string' } }, required: ['pattern'] },
    mode: 'both',
    execute: vi.fn() as unknown as ToolDefinition['execute'],
  };
}

function makeGlobTool(): ToolDefinition {
  return {
    name: 'glob',
    description: 'Find files by glob pattern',
    schema: { parameters: { pattern: { type: 'string' } }, required: ['pattern'] },
    mode: 'both',
    execute: vi.fn() as unknown as ToolDefinition['execute'],
  };
}

function makeReadTool(): ToolDefinition {
  return {
    name: 'read',
    description: 'Read file contents',
    schema: { parameters: { filePath: { type: 'string' } }, required: ['filePath'] },
    mode: 'both',
    execute: vi.fn() as unknown as ToolDefinition['execute'],
  };
}

function makeWriteFileTool(): ToolDefinition {
  return {
    name: 'write_file',
    description: 'Write content to a file',
    schema: {
      parameters: { filePath: { type: 'string' }, content: { type: 'string' } },
      required: ['filePath', 'content'],
    },
    mode: 'act',
    execute: vi.fn() as unknown as ToolDefinition['execute'],
  };
}

function makeEditFileTool(): ToolDefinition {
  return {
    name: 'edit_file',
    description: 'Edit file content',
    schema: {
      parameters: {
        filePath: { type: 'string' },
        oldString: { type: 'string' },
        newString: { type: 'string' },
      },
      required: ['filePath', 'oldString', 'newString'],
    },
    mode: 'act',
    execute: vi.fn() as unknown as ToolDefinition['execute'],
  };
}

function makePlanTools(): ToolDefinition[] {
  return [makeGrepTool(), makeGlobTool(), makeReadTool()];
}

function makeActTools(): ToolDefinition[] {
  return [...makePlanTools(), makeWriteFileTool(), makeEditFileTool()];
}

function makeMockToolRegistry() {
  return {
    planTools: vi.fn().mockReturnValue(makePlanTools()),
    actTools: vi.fn().mockReturnValue(makeActTools()),
  };
}

function makeMockStateMachine() {
  const sm = {
    currentState: 'idle' as string,
    transition: vi.fn((from: string, event: string) => {
      if (from === 'planning' && event === 'plan_generated') {
        sm.currentState = 'plan-review';
        return 'plan-review';
      }
      throw new Error(`Invalid transition: "${from}" cannot handle event "${event}"`);
    }),
  };
  return sm;
}

function makeContext(overrides?: Partial<PlanningContext>): PlanningContext {
  return {
    taskId: 'task-001',
    state: { currentState: 'planning' },
    tools: makePlanTools(),
    modelOutput: undefined,
    ...overrides,
  };
}

describe('PlanningMiddleware', () => {
  let mockRegistry: ReturnType<typeof makeMockToolRegistry>;
  let mockStateMachine: ReturnType<typeof makeMockStateMachine>;
  let middleware: PlanningMiddleware;

  beforeEach(() => {
    mockRegistry = makeMockToolRegistry();
    mockStateMachine = makeMockStateMachine();
    middleware = new PlanningMiddleware(mockRegistry as any, mockStateMachine as any);
  });

  // ═══════════════════════════════════════════════════════════════════
  // setPlanMode / setActMode
  // ═══════════════════════════════════════════════════════════════════

  describe('setPlanMode / setActMode', () => {
    it('should return exactly 3 tools from setPlanMode (grep, glob, read)', () => {
      const tools = middleware.setPlanMode();

      expect(tools).toHaveLength(3);
      expect(mockRegistry.planTools).toHaveBeenCalledOnce();
    });

    it('should return exactly 5 tools from setActMode', () => {
      const tools = middleware.setActMode();

      expect(tools).toHaveLength(5);
      expect(mockRegistry.actTools).toHaveBeenCalledOnce();
    });

    it('should have all planMode tools with mode "plan" or "both"', () => {
      const tools = middleware.setPlanMode();

      for (const tool of tools) {
        expect(['plan', 'both']).toContain(tool.mode);
      }
    });

    it('should have actMode include write_file and edit_file with mode "act"', () => {
      const tools = middleware.setActMode();

      const writeFile = tools.find((t) => t.name === 'write_file');
      const editFile = tools.find((t) => t.name === 'edit_file');

      expect(writeFile).toBeDefined();
      expect(writeFile!.mode).toBe('act');
      expect(editFile).toBeDefined();
      expect(editFile!.mode).toBe('act');
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // afterModelOutput — plan detection
  // ═══════════════════════════════════════════════════════════════════

  describe('afterModelOutput — plan detection', () => {
    it('should detect plan when model output contains ## 修改文件 section', () => {
      const ctx = makeContext({
        modelOutput: [
          '## 计划: 添加用户认证',
          '',
          '## 修改文件',
          '- src/auth/login.ts',
          '- src/auth/types.ts',
          '',
          '### 步骤 1: 创建登录表单',
          '创建一个新的登录表单组件。',
          '',
          '### 步骤 2: 添加 API 路由',
          '添加登录 API 路由。',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      expect(result.planDetected).toBe(true);
    });

    it('should detect plan when model output contains ## Affected Files (English)', () => {
      const ctx = makeContext({
        modelOutput: [
          '## Plan: Add user authentication',
          '',
          '## Affected Files',
          '- src/auth/login.ts',
          '',
          '### Step 1: Create login form',
          'Create a new login form component.',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      expect(result.planDetected).toBe(true);
    });

    it('should extract steps correctly from ### 步骤 markers', () => {
      const ctx = makeContext({
        modelOutput: [
          '## 计划: 重构',
          '',
          '## 修改文件',
          '- src/utils.ts',
          '',
          '### 步骤 1: 提取公共函数',
          '从多个文件中提取重复代码。',
          '',
          '### 步骤 2: 添加类型注解',
          '为所有公共函数添加类型。',
          '',
          '### 步骤 3: 编写测试',
          '添加单元测试。',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      expect(result.planDetected).toBe(true);
      expect(result.plan).toBeDefined();
      expect(result.plan!.steps).toHaveLength(3);
      expect(result.plan!.steps[0]).toMatchObject({
        index: 1,
        description: '提取公共函数',
      });
      expect(result.plan!.steps[1]).toMatchObject({
        index: 2,
        description: '添加类型注解',
      });
      expect(result.plan!.steps[2]).toMatchObject({
        index: 3,
        description: '编写测试',
      });
    });

    it('should extract steps correctly from ### Step markers (English)', () => {
      const ctx = makeContext({
        modelOutput: [
          '## Plan: Refactor',
          '',
          '## Affected Files',
          '- src/utils.ts',
          '',
          '### Step 1: Extract common functions',
          'Extract repeated code from multiple files.',
          '',
          '### Step 2: Add type annotations',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      expect(result.planDetected).toBe(true);
      expect(result.plan!.steps).toHaveLength(2);
      expect(result.plan!.steps[0]).toMatchObject({
        index: 1,
        description: 'Extract common functions',
      });
      expect(result.plan!.steps[1]).toMatchObject({
        index: 2,
        description: 'Add type annotations',
      });
    });

    it('should extract title from ## 计划: header (Chinese)', () => {
      const ctx = makeContext({
        modelOutput: [
          '## 计划: 添加用户认证系统',
          '',
          '## 修改文件',
          '- src/auth/login.ts',
          '',
          '### 步骤 1: 实现登录',
          '创建登录逻辑。',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      expect(result.planDetected).toBe(true);
      expect(result.plan!.title).toBe('添加用户认证系统');
    });

    it('should extract title from ## Plan: header (English)', () => {
      const ctx = makeContext({
        modelOutput: [
          '## Plan: Add authentication system',
          '',
          '## Affected Files',
          '- src/auth/login.ts',
          '',
          '### Step 1: Implement login',
          'Create login logic.',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      expect(result.planDetected).toBe(true);
      expect(result.plan!.title).toBe('Add authentication system');
    });

    it('should return planDetected=false when no plan markers present', () => {
      const ctx = makeContext({
        modelOutput: 'Here is some regular chat response without any plan structure.',
      });

      const result = middleware.afterModelOutput(ctx);

      expect(result.planDetected).toBe(false);
      expect(result.plan).toBeUndefined();
      expect(result.error).toBeUndefined();
    });

    it('should trigger stateMachine.transition from planning to plan-review', () => {
      mockStateMachine.currentState = 'planning';
      const ctx = makeContext({
        modelOutput: [
          '## 计划: Test',
          '',
          '## 修改文件',
          '- src/test.ts',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      expect(mockStateMachine.transition).toHaveBeenCalledWith('planning', 'plan_generated');
      expect(result.stateTransition).toEqual({
        from: 'planning',
        event: 'plan_generated',
        to: 'plan-review',
      });
    });

    it('should NOT trigger transition when state is not planning', () => {
      mockStateMachine.currentState = 'acting';
      const ctx = makeContext({
        state: { currentState: 'acting' },
        modelOutput: [
          '## 计划: Test',
          '',
          '## 修改文件',
          '- src/test.ts',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      // Plan is still detected, but no transition should be fired
      expect(result.planDetected).toBe(true);
      expect(result.stateTransition).toBeUndefined();
      expect(mockStateMachine.transition).not.toHaveBeenCalled();
    });

    it('should handle empty modelOutput gracefully', () => {
      const ctx = makeContext({ modelOutput: '' });

      const result = middleware.afterModelOutput(ctx);

      expect(result.planDetected).toBe(false);
      expect(result.plan).toBeUndefined();
      expect(result.error).toBeUndefined();
    });

    it('should handle undefined modelOutput gracefully', () => {
      const ctx = makeContext({ modelOutput: undefined });

      const result = middleware.afterModelOutput(ctx);

      expect(result.planDetected).toBe(false);
      expect(result.plan).toBeUndefined();
      expect(result.error).toBeUndefined();
    });

    it('should extract affected files from ## 修改文件 section', () => {
      const ctx = makeContext({
        modelOutput: [
          '## 计划: 重构',
          '',
          '## 修改文件',
          '- src/utils/helpers.ts',
          '- src/components/Button.tsx',
          '- tests/utils.test.ts',
          '',
          '### 步骤 1: 重构',
          '重构公共逻辑。',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      expect(result.plan!.affectedFiles).toEqual([
        'src/utils/helpers.ts',
        'src/components/Button.tsx',
        'tests/utils.test.ts',
      ]);
    });

    it('should extract affected files from ## Affected Files section (English)', () => {
      const ctx = makeContext({
        modelOutput: [
          '## Plan: Refactor',
          '',
          '## Affected Files',
          '- src/utils.ts',
          '- src/index.ts',
          '',
          '### Step 1: Refactor',
          'Refactor shared logic.',
        ].join('\n'),
      });

      const result = middleware.afterModelOutput(ctx);

      expect(result.plan!.affectedFiles).toEqual([
        'src/utils.ts',
        'src/index.ts',
      ]);
    });

    it('should include rawMarkdown in the plan', () => {
      const markdown = [
        '## 计划: Test Plan',
        '',
        '## 修改文件',
        '- src/test.ts',
        '',
        '### 步骤 1: 测试',
        '运行测试。',
      ].join('\n');

      const ctx = makeContext({ modelOutput: markdown });

      const result = middleware.afterModelOutput(ctx);

      expect(result.plan!.rawMarkdown).toBe(markdown);
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // checkToolAllowed — double safety (FR-027)
  // ═══════════════════════════════════════════════════════════════════

  describe('checkToolAllowed — double safety (FR-027)', () => {
    it('should disallow write_file when state is planning', () => {
      const result = middleware.checkToolAllowed('write_file', 'planning');

      expect(result.allowed).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error).toContain('write_file');
    });

    it('should disallow edit_file when state is planning', () => {
      const result = middleware.checkToolAllowed('edit_file', 'planning');

      expect(result.allowed).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error).toContain('edit_file');
    });

    it('should disallow write_file when state is plan-review', () => {
      const result = middleware.checkToolAllowed('write_file', 'plan-review');

      expect(result.allowed).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should disallow edit_file when state is plan-review', () => {
      const result = middleware.checkToolAllowed('edit_file', 'plan-review');

      expect(result.allowed).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should allow grep when state is planning', () => {
      const result = middleware.checkToolAllowed('grep', 'planning');

      expect(result.allowed).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should allow glob when state is planning', () => {
      const result = middleware.checkToolAllowed('glob', 'planning');

      expect(result.allowed).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should allow read when state is planning', () => {
      const result = middleware.checkToolAllowed('read', 'planning');

      expect(result.allowed).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should allow all tools when state is acting', () => {
      expect(middleware.checkToolAllowed('write_file', 'acting').allowed).toBe(true);
      expect(middleware.checkToolAllowed('edit_file', 'acting').allowed).toBe(true);
      expect(middleware.checkToolAllowed('grep', 'acting').allowed).toBe(true);
      expect(middleware.checkToolAllowed('glob', 'acting').allowed).toBe(true);
      expect(middleware.checkToolAllowed('read', 'acting').allowed).toBe(true);
    });

    it('should allow tools for unknown states (do not block unnecessarily)', () => {
      const result = middleware.checkToolAllowed('write_file', 'some_unknown_state');

      expect(result.allowed).toBe(true);
      expect(result.error).toBeUndefined();
    });
  });
});
