import type { Plan, PlanStep } from '@/lib/types';

export class PlanBuilder {
  parseFromMarkdown(markdown: string): Plan {
    const title = this.extractTitle(markdown);
    const steps = this.extractSteps(markdown);
    const affectedFiles = this.extractAffectedFiles(markdown);

    const plan: Plan = {
      id: this.generateId(),
      taskId: '', // populated by caller
      title,
      steps,
      affectedFiles,
      rawMarkdown: markdown,
      createdAt: Date.now(),
    };

    return plan;
  }

  validate(plan: Plan): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (plan.steps.length === 0) {
      errors.push('计划必须包含至少一个步骤');
    }

    if (plan.affectedFiles.length === 0) {
      errors.push('计划必须包含至少一个文件');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  private extractTitle(markdown: string): string {
    const match = markdown.match(/^# (.+)$/m);
    if (match) {
      return match[1].trim();
    }
    return '';
  }

  private extractSteps(markdown: string): PlanStep[] {
    const steps: PlanStep[] = [];

    // Match "### 步骤 N: description" pattern
    const stepRegex = /^### 步骤 (\d+): (.+)$/gm;
    const matches = Array.from(markdown.matchAll(stepRegex));

    for (const match of matches) {
      const index = parseInt(match[1], 10);
      const description = match[2].trim();

      // Try to extract file from the content following the step header
      const headerEnd = match.index! + match[0].length;
      const nextSectionStart = markdown.indexOf('###', headerEnd);
      const contentEnd = nextSectionStart !== -1 ? nextSectionStart : markdown.length;
      const stepContent = markdown.slice(headerEnd, contentEnd);

      // Look for file paths in the step content
      const fileMatch = stepContent.match(
        /(?:src\/[\w./-]+|tests\/[\w./-]+)\.[\w]+/,
      );

      // Estimate tool based on description keywords
      const estimatedTool = this.estimateTool(description);

      const step: PlanStep = {
        index,
        description,
        estimatedTool,
      };

      if (fileMatch) {
        step.file = fileMatch[0];
      }

      steps.push(step);
    }

    return steps;
  }

  private extractAffectedFiles(markdown: string): string[] {
    const files: string[] = [];

    // Find "## 修改文件" section
    const sectionMatch = markdown.match(/(?:^|\n)## 修改文件\s*\n([\s\S]*?)(?=\n##|$)/);
    if (!sectionMatch) return files;

    const sectionContent = sectionMatch[1];

    // Match lines that start with "- " followed by a file path
    const fileRegex = /^-\s+(.+)$/gm;
    const matches = Array.from(sectionContent.matchAll(fileRegex));

    for (const match of matches) {
      const filePath = match[1].trim();
      if (filePath) {
        files.push(filePath);
      }
    }

    return files;
  }

  private estimateTool(description: string): string {
    const lower = description.toLowerCase();
    if (lower.includes('测试') || lower.includes('test')) return 'edit_file';
    if (lower.includes('类型') || lower.includes('接口') || lower.includes('type') || lower.includes('interface')) return 'edit_file';
    if (lower.includes('修改') || lower.includes('更新') || lower.includes('添加') || lower.includes('创建')) return 'edit_file';
    return 'edit_file';
  }

  private generateId(): string {
    return crypto.randomUUID();
  }
}
