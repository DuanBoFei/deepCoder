import { PathGuard, PathGuardCheckResult } from '@/hitl/path-guard';
import { detectSensitive } from '@/hitl/sensitive-file-detect';
import { MAX_STEPS, MAX_TOKENS, TOKEN_WARN_THRESHOLD } from '@/lib/constants';

export interface GuardContext {
  state: { currentState: string; taskId?: string };
  stepCount: number;
  tokenCount: number;
  toolCalls: Array<{ toolName: string; args: Record<string, unknown> }>;
  warnings: string[];
}

export interface GuardResult {
  allowed: boolean;
  reason?: string;
  warnings: string[];
  stepCount: number;
  tokenCount: number;
  shouldSummarize: boolean;
  shouldFail: boolean;
}

const FILE_WRITE_TOOLS = new Set(['write_file', 'edit_file']);

export class GuardMiddleware {
  private pathGuard: PathGuard;
  private maxSteps: number;
  private maxTokens: number;
  private tokenWarnThreshold: number;

  constructor({
    pathGuard,
    maxSteps = MAX_STEPS,
    maxTokens = MAX_TOKENS,
    tokenWarnThreshold = TOKEN_WARN_THRESHOLD,
  }: {
    pathGuard: PathGuard;
    maxSteps?: number;
    maxTokens?: number;
    tokenWarnThreshold?: number;
  }) {
    this.pathGuard = pathGuard;
    this.maxSteps = maxSteps;
    this.maxTokens = maxTokens;
    this.tokenWarnThreshold = tokenWarnThreshold;
  }

  checkBeforeTool(
    context: GuardContext,
    toolName: string,
    args: Record<string, unknown>,
  ): GuardResult {
    // Increment stepCount
    context.stepCount += 1;

    const warnings: string[] = [...context.warnings];
    let shouldSummarize = false;
    const allowed = true;
    let reason: string | undefined;

    // Check step limit
    if (context.stepCount > this.maxSteps) {
      shouldSummarize = true;
      warnings.push('Step limit exceeded');
    }

    // Path guard checks for file-modifying tools
    if (FILE_WRITE_TOOLS.has(toolName)) {
      const filePath = args.filePath;
      if (typeof filePath === 'string' && filePath.length > 0) {
        const pathResult: PathGuardCheckResult = this.pathGuard.check(filePath);
        if (!pathResult.allowed) {
          return {
            allowed: false,
            reason: pathResult.reason,
            warnings,
            stepCount: context.stepCount,
            tokenCount: context.tokenCount,
            shouldSummarize,
            shouldFail: false,
          };
        }
      }

      // Sensitive file detection (warning only, does not block)
      if (typeof filePath === 'string' && filePath.length > 0) {
        const sensitiveResult = detectSensitive(filePath);
        if (sensitiveResult.isSensitive && sensitiveResult.reason) {
          warnings.push(sensitiveResult.reason);
        }
      }
    }

    return {
      allowed,
      reason,
      warnings,
      stepCount: context.stepCount,
      tokenCount: context.tokenCount,
      shouldSummarize,
      shouldFail: false,
    };
  }

  trackTokens(context: GuardContext, delta: number): GuardResult {
    context.tokenCount += delta;

    const tokenRatio = context.tokenCount / this.maxTokens;
    const shouldFail = context.tokenCount >= this.maxTokens;
    const shouldSummarize = tokenRatio > this.tokenWarnThreshold;
    const warnings: string[] = [...context.warnings];

    if (shouldSummarize) {
      warnings.push('Token limit approaching');
    }

    return {
      allowed: !shouldFail,
      reason: shouldFail ? 'Token limit exceeded' : undefined,
      warnings,
      stepCount: context.stepCount,
      tokenCount: context.tokenCount,
      shouldSummarize,
      shouldFail,
    };
  }
}
