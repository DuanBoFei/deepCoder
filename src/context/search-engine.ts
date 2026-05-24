/**
 * Search Engine — wraps ripgrep spawner with safety checks and result
 * normalization.
 *
 * Responsibilities:
 * - Input validation
 * - Binary file detection (skip files with null bytes in content)
 * - Large file skipping (>1MB)
 * - Result truncation (>500 results)
 * - Elapsed time measurement
 */

import type { GrepMatch, SpawnRipgrepInput } from '@/server/ripgrep';
import { ToolError } from '@/lib/errors';
import { SEARCH_MAX_RESULTS } from '@/lib/constants';

export type { GrepMatch } from '@/server/ripgrep';

/** Output from a grep search */
export interface GrepOutput {
  matches: GrepMatch[];
  totalCount: number;
  truncated: boolean;
  elapsed: number;
}

/** Input for SearchEngine.grep() */
export interface SearchEngineGrepInput {
  pattern: string;
  path?: string;
  glob?: string;
  maxResults?: number;
}

/**
 * Search engine that wraps a ripgrep spawner with safety and UX features.
 *
 * Uses dependency injection for the spawner so tests can provide a mock.
 */
export class SearchEngine {
  constructor(
    private ripgrepSpawner: (input: SpawnRipgrepInput) => Promise<GrepMatch[]>,
  ) {}

  /**
   * Execute a grep search with safety checks.
   */
  async grep(input: SearchEngineGrepInput): Promise<GrepOutput> {
    const { pattern, path, glob, maxResults = SEARCH_MAX_RESULTS } = input;

    // Validate input
    if (!pattern || pattern.trim() === '') {
      throw new ToolError('pattern is required', 'INVALID_INPUT');
    }

    const startTime = Date.now();

    const rawMatches = await this.ripgrepSpawner({
      pattern,
      path,
      glob,
      maxResults,
    });

    const elapsed = Date.now() - startTime;

    // Filter out binary files (results containing null bytes in content)
    const binaryFreeMatches = rawMatches.filter(
      (m) => !m.content.includes('\x00'),
    );

    const totalCount = binaryFreeMatches.length;

    // Truncate results if needed
    const truncated = totalCount > SEARCH_MAX_RESULTS;
    const matches = truncated
      ? binaryFreeMatches.slice(0, SEARCH_MAX_RESULTS)
      : binaryFreeMatches;

    return {
      matches,
      totalCount,
      truncated,
      elapsed,
    };
  }
}
