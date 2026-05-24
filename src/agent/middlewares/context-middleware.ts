/**
 * Context Middleware
 *
 * Injects project context into the LLM prompt and triggers summarization
 * when step/token budgets are exceeded.
 *
 * - beforeModel: Builds system prompt with file tree, gitignore rules, AGENTS.md
 * - shouldSummarize: Checks if step count or token usage triggers summarization
 * - buildFileTreeSummary: Generates a text file tree for the workspace
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { FileIndexer, type FileNode } from '@/context/file-indexer';
import { GitignoreParser, type IgnoreRule } from '@/context/gitignore-parser';
import { MAX_STEPS, MAX_TOKENS, TOKEN_WARN_THRESHOLD } from '@/lib/constants';

export interface ContextMiddlewareConfig {
  fileIndexer: FileIndexer;
  workspaceRoot: string;
  maxSteps?: number;
  maxTokens?: number;
  tokenWarnThreshold?: number;
}

export interface BeforeModelResult {
  systemPrompt: string;
  contextFiles: string[];
  warnings: string[];
}

export class ContextMiddleware {
  private readonly fileIndexer: FileIndexer;
  private readonly gitignoreParser: GitignoreParser;
  private readonly workspaceRoot: string;
  private readonly maxSteps: number;
  private readonly maxTokens: number;
  private readonly tokenWarnThreshold: number;

  constructor(config: ContextMiddlewareConfig) {
    this.fileIndexer = config.fileIndexer;
    this.workspaceRoot = config.workspaceRoot;
    this.maxSteps = config.maxSteps ?? MAX_STEPS;
    this.maxTokens = config.maxTokens ?? MAX_TOKENS;
    this.tokenWarnThreshold =
      config.tokenWarnThreshold ?? TOKEN_WARN_THRESHOLD;
    this.gitignoreParser = new GitignoreParser();
  }

  /**
   * Build system context to inject before LLM call.
   * Includes file tree summary, gitignore rules, and AGENTS.md content.
   */
  async beforeModel(
    historySteps: number,
    historyTokens: number,
  ): Promise<BeforeModelResult> {
    const warnings: string[] = [];
    const contextFiles: string[] = [];

    // Build file tree summary
    const fileTree = await this.buildFileTreeSummary();

    // Load AGENTS.md if exists
    const agentsMdPath = path.join(this.workspaceRoot, 'AGENTS.md');
    let agentsMdContent = '';
    try {
      if (fs.existsSync(agentsMdPath)) {
        agentsMdContent = fs.readFileSync(agentsMdPath, 'utf-8');
        contextFiles.push('AGENTS.md');
      }
    } catch {
      // Gracefully skip if AGENTS.md doesn't exist or can't be read
    }

    // Load gitignore rules
    let gitignoreSummary = '';
    try {
      const rules = await this.gitignoreParser.parseFile(
        path.join(this.workspaceRoot, '.gitignore'),
      );
      if (rules.length > 0) {
        gitignoreSummary = `\n## .gitignore Rules\n${rules
          .map((r: IgnoreRule) => `- ${r.negated ? '!' : ''}${r.pattern}`)
          .join('\n')}`;
      }
    } catch {
      // Skip gitignore if it can't be parsed
    }

    // Check for warnings
    if (historySteps > this.maxSteps) {
      warnings.push(
        `Step count warning: ${historySteps} steps exceeded max ${this.maxSteps}. Consider summarization.`,
      );
    }

    const tokenRatio = historyTokens / this.maxTokens;
    if (tokenRatio > this.tokenWarnThreshold) {
      warnings.push(
        `Token usage warning: ${historyTokens} tokens (${Math.round(tokenRatio * 100)}%) exceeds ${Math.round(this.tokenWarnThreshold * 100)}% threshold of ${this.maxTokens}.`,
      );
    }

    if (historyTokens >= this.maxTokens) {
      warnings.push(
        `Token budget exhausted: ${historyTokens} >= ${this.maxTokens}. Summarization required.`,
      );
    }

    // Build system prompt
    const systemPrompt = [
      `## Workspace: ${this.workspaceRoot}`,
      '',
      '## File Tree',
      '```',
      fileTree,
      '```',
      gitignoreSummary,
      agentsMdContent
        ? `\n## Instructions (AGENTS.md)\n${agentsMdContent}`
        : '',
      warnings.length > 0
        ? `\n## Warnings\n${warnings.map((w) => `- ${w}`).join('\n')}`
        : '',
    ]
      .join('\n')
      .trim();

    return { systemPrompt, contextFiles, warnings };
  }

  /**
   * Check if context summarization is needed.
   * Returns true when stepCount > maxSteps or tokenCount > tokenWarnThreshold * maxTokens.
   */
  shouldSummarize(stepCount: number, tokenCount: number): boolean {
    if (stepCount > this.maxSteps) {
      return true;
    }

    if (tokenCount >= this.maxTokens) {
      return true;
    }

    if (tokenCount / this.maxTokens > this.tokenWarnThreshold) {
      return true;
    }

    return false;
  }

  /**
   * Build a text file tree summary from the workspace.
   */
  async buildFileTreeSummary(): Promise<string> {
    const tree = await this.fileIndexer.scan(this.workspaceRoot);
    const lines: string[] = [];
    this.renderTree(tree, lines, '');
    return lines.join('\n').replace(/\\/g, '/');
  }

  /**
   * Recursively render file tree nodes to text lines
   */
  private renderTree(
    nodes: FileNode[],
    lines: string[],
    prefix: string,
  ): void {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const isLast = i === nodes.length - 1;
      const connector = isLast ? '└── ' : '├── ';

      if (node.type === 'folder') {
        lines.push(`${prefix}${connector}${node.name}/`);
        const children = node.children || [];
        const childPrefix = prefix + (isLast ? '    ' : '│   ');
        this.renderTree(children, lines, childPrefix);
      } else {
        lines.push(`${prefix}${connector}${node.name}`);
      }
    }
  }
}
