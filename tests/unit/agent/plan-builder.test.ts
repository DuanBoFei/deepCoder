import { describe, it, expect } from 'vitest';
import { PlanBuilder } from '@/agent/plan-builder';

describe('PlanBuilder', () => {
  const builder = new PlanBuilder();

  const sampleMarkdown = `# 给 /api/users 路由添加分页

## 修改计划

### 步骤 1: 修改路由文件
在 src/routes/users.ts 中添加 page 和 limit 参数处理

### 步骤 2: 更新接口类型
在 src/types/api.ts 中添加分页参数类型定义

### 步骤 3: 添加分页测试
在 tests/users.test.ts 中添加分页功能的测试用例

## 修改文件
- src/routes/users.ts
- src/types/api.ts
- tests/users.test.ts
`;

  describe('parseFromMarkdown', () => {
    it('should extract plan steps from markdown', () => {
      const plan = builder.parseFromMarkdown(sampleMarkdown);
      expect(plan.steps.length).toBe(3);
      expect(plan.steps[0]).toEqual({
        index: 1,
        description: '修改路由文件',
        estimatedTool: 'edit_file',
        file: 'src/routes/users.ts',
      });
    });

    it('should extract affected files', () => {
      const plan = builder.parseFromMarkdown(sampleMarkdown);
      expect(plan.affectedFiles).toContain('src/routes/users.ts');
      expect(plan.affectedFiles).toContain('src/types/api.ts');
      expect(plan.affectedFiles).toContain('tests/users.test.ts');
    });

    it('should extract title from first h1', () => {
      const plan = builder.parseFromMarkdown(sampleMarkdown);
      expect(plan.title).toBe('给 /api/users 路由添加分页');
    });

    it('should generate a plan id', () => {
      const plan = builder.parseFromMarkdown(sampleMarkdown);
      expect(plan.id).toBeTruthy();
      expect(typeof plan.id).toBe('string');
    });
  });

  describe('validate', () => {
    it('should pass for a valid plan', () => {
      const plan = builder.parseFromMarkdown(sampleMarkdown);
      const result = builder.validate(plan);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should fail for a plan with no steps', () => {
      const plan = builder.parseFromMarkdown('# Empty Plan\n\nNo steps here.');
      const result = builder.validate(plan);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('步骤'))).toBe(true);
    });

    it('should fail for a plan with no files', () => {
      const md = '# Plan\n\n### 步骤 1: Something\nJust do something\n\n## 修改文件';
      const plan = builder.parseFromMarkdown(md);
      const result = builder.validate(plan);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('文件'))).toBe(true);
    });
  });
});
