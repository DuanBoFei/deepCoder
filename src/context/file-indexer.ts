/**
 * File Indexer — scans directory trees and applies .gitignore rules.
 *
 * Server-side only (uses Node.js fs module).
 *
 * Features:
 * - Recursive directory scanning
 * - .gitignore rule filtering
 * - Glob pattern matching for file discovery
 *
 * Uses dependency injection for filesystem access so tests can provide mocks.
 */

import { join } from 'node:path';
import { GitignoreParser, type IgnoreRule } from '@/context/gitignore-parser';

/** A node in the file tree */
export interface FileNode {
  name: string;
  type: 'file' | 'folder';
  path: string;
  children?: FileNode[];
}

/** Options for FileIndexer.scan() */
export interface ScanOptions {
  /** Maximum recursion depth (0 = root only) */
  maxDepth?: number;
  /** Pre-parsed .gitignore rules */
  ignoreRules?: IgnoreRule[];
  /** Automatically load .gitignore from rootPath */
  autoGitignore?: boolean;
}

/** Options for FileIndexer.glob() */
export interface GlobOptions {
  /** Maximum recursion depth (0 = root only) */
  maxDepth?: number;
  /** Pre-parsed .gitignore rules */
  ignoreRules?: IgnoreRule[];
}

/** Signature for readdir-like functions (e.g., fs/promises.readdir) */
export type ReaddirFn = (path: string, options?: { withFileTypes?: boolean }) => Promise<Array<{ name: string; isDirectory(): boolean; isFile(): boolean }>>;

/** Signature for reading a gitignore file */
export type ReadFileFn = (path: string) => Promise<string>;

/**
 * File system indexer for project directory scanning.
 *
 * Accepts optional filesystem dependencies via constructor for testability.
 * In production, pass `readdir` from `node:fs/promises`.
 */
export class FileIndexer {
  private gitignoreParser = new GitignoreParser();
  private _readdir?: ReaddirFn;
  private _readFile?: ReadFileFn;

  constructor(deps?: { readdir?: ReaddirFn; readFile?: ReadFileFn }) {
    if (deps?.readdir) {
      this._readdir = deps.readdir;
    }
    this._readFile = deps?.readFile;
  }

  /**
   * Lazy-init the actual readdir from node:fs/promises.
   */
  private async _getReaddir(): Promise<ReaddirFn> {
    if (this._readdir) {
      return this._readdir;
    }
    const fs = await import('node:fs/promises');
    return fs.readdir as unknown as ReaddirFn;
  }

  /**
   * Scan a directory recursively and return a tree of FileNodes.
   */
  async scan(rootPath: string, options: ScanOptions = {}): Promise<FileNode[]> {
    const {
      maxDepth = 100,
      ignoreRules = [],
      autoGitignore = true,
    } = options;

    let rules = [...ignoreRules];

    // Auto-load .gitignore from root
    if (autoGitignore) {
      const gitignorePath = join(rootPath, '.gitignore');
      try {
        if (this._readFile) {
          const content = await this._readFile(gitignorePath);
          rules = [...rules, ...this.gitignoreParser.parse(content)];
        } else {
          const fileRules = await this.gitignoreParser.parseFile(gitignorePath);
          rules = [...rules, ...fileRules];
        }
      } catch {
        // File doesn't exist or can't be read — ignore
      }
    }

    return this._scanDir(rootPath, rootPath, rules, 0, maxDepth);
  }

  /**
   * Internal recursive scan with depth tracking.
   */
  private async _scanDir(
    rootPath: string,
    currentPath: string,
    rules: IgnoreRule[],
    currentDepth: number,
    maxDepth: number,
  ): Promise<FileNode[]> {
    if (currentDepth > maxDepth) return [];

    const nodes: FileNode[] = [];
    const readdir = await this._getReaddir();
    let entries;

    try {
      entries = await readdir(currentPath, { withFileTypes: true });
    } catch {
      return [];
    }

    for (const entry of entries) {
      const entryPath = join(currentPath, entry.name);
      const relativePath = this._relative(rootPath, entryPath);

      // Check gitignore rules
      if (this._isIgnored(relativePath, entry.isDirectory(), rules)) {
        continue;
      }

      if (entry.isDirectory()) {
        const children = await this._scanDir(
          rootPath,
          entryPath,
          rules,
          currentDepth + 1,
          maxDepth,
        );
        nodes.push({
          name: entry.name,
          type: 'folder',
          path: this._normalizePath(entryPath),
          children,
        });
      } else {
        nodes.push({
          name: entry.name,
          type: 'file',
          path: this._normalizePath(entryPath),
        });
      }
    }

    return nodes;
  }

  /**
   * Glob search — find files matching a glob pattern.
   *
   * Supports basic patterns:
   * - ** (matches any number of directories)
   * - * (matches any characters except path separator)
   * - ? (matches single character except path separator)
   *
   * Returns absolute paths of matching files.
   */
  async glob(pattern: string, rootPath: string, options: GlobOptions = {}): Promise<string[]> {
    const { maxDepth = 100, ignoreRules = [] } = options;

    // Build regex from glob pattern
    const regex = this._globToRegex(pattern);

    const results: string[] = [];
    await this._globWalk(rootPath, rootPath, regex, results, ignoreRules, 0, maxDepth);

    return results;
  }

  /**
   * Walk directory tree for glob matching.
   */
  private async _globWalk(
    rootPath: string,
    currentPath: string,
    regex: RegExp & { patternIncludesPath: boolean },
    results: string[],
    rules: IgnoreRule[],
    currentDepth: number,
    maxDepth: number,
  ): Promise<void> {
    if (currentDepth > maxDepth) return;

    const readdir = await this._getReaddir();
    let entries;
    try {
      entries = await readdir(currentPath, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const entryPath = join(currentPath, entry.name);
      const relativePath = this._relative(rootPath, entryPath);
      // Normalize to forward slashes for matching
      const normalizedRel = relativePath.replace(/\\/g, '/');

      // Check gitignore rules
      if (this._isIgnored(relativePath, entry.isDirectory(), rules)) {
        continue;
      }

      if (entry.isDirectory()) {
        // Also check if directory itself matches the glob
        if (regex.test(normalizedRel) || regex.test(normalizedRel + '/')) {
          // Directories matching a glob... typically we don't add directories
          // but we continue to recurse regardless
        }
        await this._globWalk(
          rootPath,
          entryPath,
          regex,
          results,
          rules,
          currentDepth + 1,
          maxDepth,
        );
      } else if (entry.isFile()) {
        // Test against basename for simple patterns, full path for path patterns
        const hasPathSeparator = regex.patternIncludesPath;
        const testPath = hasPathSeparator
          ? relativePath.replace(/\\/g, '/')
          : entry.name;
        if (regex.test(testPath)) {
          results.push(this._normalizePath(entryPath));
        }
      }
    }
  }

  /**
   * Check if a file or directory should be ignored.
   */
  private _isIgnored(
    relativePath: string,
    isDirectory: boolean,
    rules: IgnoreRule[],
  ): boolean {
    return this.gitignoreParser.shouldIgnore(relativePath, rules);
  }

  /**
   * Get relative path from root to target (normalized to forward slashes).
   */
  private _relative(root: string, target: string): string {
    const nRoot = this._normalizePath(root);
    const nTarget = this._normalizePath(target);

    if (nTarget.startsWith(nRoot)) {
      let rel = nTarget.slice(nRoot.length);
      // Strip leading separator
      if (rel.startsWith('/')) {
        rel = rel.slice(1);
      }
      return rel || '.';
    }
    return nTarget;
  }

  /**
   * Convert a glob pattern to a regular expression.
   */
  /**
   * Normalize a path to forward slashes for cross-platform consistency.
   */
  private _normalizePath(p: string): string {
    return p.replace(/\\/g, '/');
  }

  /**
   * Convert a glob pattern to a regular expression.
   *
   * Returns a RegExp with an additional `patternIncludesPath` property
   * that indicates whether the pattern contains `/` (path separator).
   */
  private _globToRegex(pattern: string): RegExp & { patternIncludesPath: boolean } {
    let regexStr = '^'; // Anchor to start

    let i = 0;
    while (i < pattern.length) {
      const ch = pattern[i];

      if (ch === '*' && pattern[i + 1] === '*') {
        // **/ or trailing **
        if (i + 2 < pattern.length && pattern[i + 2] === '/') {
          regexStr += '(.*/)?';
          i += 3;
        } else if (i + 2 >= pattern.length) {
          regexStr += '.*';
          i += 2;
        } else {
          regexStr += '.*';
          i += 2;
        }
      } else if (ch === '*') {
        regexStr += '[^/]*';
        i += 1;
      } else if (ch === '?') {
        regexStr += '[^/]';
        i += 1;
      } else if (ch === '.') {
        regexStr += '\\.';
        i += 1;
      } else if ('+(){}[]|^$\\'.includes(ch)) {
        regexStr += '\\' + ch;
        i += 1;
      } else if (ch === '/') {
        regexStr += '/';
        i += 1;
      } else {
        regexStr += ch;
        i += 1;
      }
    }

    regexStr += '$'; // Anchor to end

    const regex = Object.defineProperty(
      new RegExp(regexStr),
      'patternIncludesPath',
      { value: pattern.includes('/'), writable: false },
    ) as RegExp & { patternIncludesPath: boolean };
    return regex;
  }
}
