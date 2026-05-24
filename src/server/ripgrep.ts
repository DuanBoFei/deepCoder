/**
 * ripgrep spawner — wraps the `rg` CLI as a child process.
 *
 * On Windows, rg.exe from scoop/choco is typically on PATH.
 * If rg is not found, a ToolError with code RIPGREP_NOT_FOUND is thrown.
 */

import { spawn } from 'node:child_process';
import { ToolError } from '@/lib/errors';

/** A single ripgrep match with precise offset information */
export interface GrepMatch {
  file: string;
  line: number;
  column: number;
  content: string;
  matchStart: number;
  matchEnd: number;
}

/** Input parameters for spawnRipgrep */
export interface SpawnRipgrepInput {
  pattern: string;
  path?: string;
  glob?: string;
  maxResults?: number;
  caseSensitive?: boolean;
}

/**
 * Spawn ripgrep with the given input parameters and parse its --json output.
 *
 * Uses `rg --json --path-separator /` so output is always valid JSON
 * with Unix-style path separators.
 *
 * @throws ToolError with code='RIPGREP_NOT_FOUND' if rg is not installed
 */
export function spawnRipgrep(input: SpawnRipgrepInput): Promise<GrepMatch[]> {
  const { pattern, path, glob, maxResults, caseSensitive } = input;

  // Validate input
  if (!pattern || pattern.trim() === '') {
    return Promise.reject(new ToolError('pattern is required', 'INVALID_INPUT'));
  }

  return new Promise((resolve, reject) => {
    const args: string[] = [
      '--json',
      '--path-separator',
      '/',
    ];

    // Case sensitivity: default is case-sensitive (rg default)
    if (caseSensitive === false) {
      args.push('-i');
    }

    if (maxResults !== undefined) {
      args.push('--max-count', String(maxResults));
    }

    if (glob) {
      args.push('--glob', glob);
    }

    // Pattern comes last, then optional path
    args.push('--', pattern);
    if (path) {
      args.push(path);
    }

    let childProcess;
    try {
      childProcess = spawn('rg', args, {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err: unknown) {
      const errorCode = (err as NodeJS.ErrnoException)?.code;
      if (errorCode === 'ENOENT') {
        reject(
          new ToolError(
            'ripgrep (rg) is not installed. Please install ripgrep: https://github.com/BurntSushi/ripgrep',
            'RIPGREP_NOT_FOUND',
          ),
        );
        return;
      }
      reject(err);
      return;
    }

    const matches: GrepMatch[] = [];
    let buffer = '';

    childProcess.stdout!.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      // Keep the last incomplete line in the buffer
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line);
          if (parsed.type === 'match') {
            const data = parsed.data;
            const pathText = data.path?.text || '';
            const lineNumber = data.line_number ?? 1;
            const content = data.lines?.text || '';
            const match = data.submatches?.[0] || {};

            // Calculate column from match start
            const matchStart = match.start ?? 0;
            const matchEnd = match.end ?? content.length;

            // Column is matchStart + 1 (1-based)
            const column = matchStart + 1;

            matches.push({
              file: pathText,
              line: lineNumber,
              column,
              content: content.replace(/\n$/, ''),
              matchStart,
              matchEnd: matchEnd < 0 ? 0 : matchEnd,
            });
          }
        } catch {
          // Skip non-JSON lines
        }
      }
    });

    childProcess.stderr!.on('data', (_chunk: Buffer) => {
      // ripgrep may output non-JSON error messages to stderr
    });

    childProcess.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') {
        reject(
          new ToolError(
            'ripgrep (rg) is not installed. Please install ripgrep: https://github.com/BurntSushi/ripgrep',
            'RIPGREP_NOT_FOUND',
          ),
        );
      } else {
        reject(err);
      }
    });

    childProcess.on('close', (code) => {
      // Process any remaining buffer
      if (buffer.trim()) {
        try {
          const parsed = JSON.parse(buffer.trim());
          if (parsed.type === 'match') {
            const data = parsed.data;
            const pathText = data.path?.text || '';
            const lineNumber = data.line_number ?? 1;
            const content = data.lines?.text || '';
            const match = data.submatches?.[0] || {};
            const matchStart = match.start ?? 0;
            const matchEnd = match.end ?? content.length;

            matches.push({
              file: pathText,
              line: lineNumber,
              column: matchStart + 1,
              content: content.replace(/\n$/, ''),
              matchStart,
              matchEnd: matchEnd < 0 ? 0 : matchEnd,
            });
          }
        } catch {
          // Non-JSON, ignore
        }
      }

      // rg exit code: 0=matches found, 1=no matches, 2=error
      if (code === 2) {
        reject(
          new ToolError(
            `ripgrep exited with error code ${code}`,
            'RIPGREP_ERROR',
          ),
        );
        return;
      }

      resolve(matches);
    });
  });
}
