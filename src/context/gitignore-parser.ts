/**
 * .gitignore rule parser
 *
 * Parses gitignore content into structured rules and evaluates
 * file paths against those rules following gitignore semantics.
 */

export interface IgnoreRule {
  /** The glob pattern (without leading ! for negated patterns) */
  pattern: string;
  /** Whether this is a negation pattern (started with !) */
  negated: boolean;
}

export class GitignoreParser {
  /**
   * Parse .gitignore content string into IgnoreRule array.
   * Rules are returned in order so later rules override earlier ones.
   */
  parse(content: string): IgnoreRule[] {
    const rules: IgnoreRule[] = [];
    const lines = content.split('\n');

    for (const rawLine of lines) {
      let line = rawLine.trim();

      // Skip empty and comment lines
      if (line === '' || (line.startsWith('#') && !line.startsWith('\\#'))) {
        continue;
      }

      // Handle negated patterns
      let negated = false;
      if (line.startsWith('!')) {
        negated = true;
        line = line.slice(1);
      }

      rules.push({ pattern: line, negated });
    }

    return rules;
  }

  /**
   * Read and parse a .gitignore file from disk.
   * Returns parsed rules or empty array if file doesn't exist.
   */
  async parseFile(gitignorePath: string): Promise<IgnoreRule[]> {
    try {
      const fs = await import('node:fs/promises');
      const content = await fs.readFile(gitignorePath, 'utf-8');
      return this.parse(content);
    } catch {
      return [];
    }
  }

  /**
   * Check if a file path should be ignored based on gitignore rules.
   *
   * @param filePath - Relative file path to check (e.g., "src/index.ts" or "node_modules")
   * @param rules - Parsed ignore rules from parse()
   * @returns true if the file should be ignored
   */
  shouldIgnore(filePath: string, rules: IgnoreRule[]): boolean {
    if (rules.length === 0) return false;

    let ignored = false;

    for (const rule of rules) {
      if (this._matches(filePath, rule.pattern)) {
        // Last matching rule wins per gitignore semantics
        ignored = !rule.negated;
      }
    }

    return ignored;
  }

  /**
   * Check if a file path matches a single gitignore pattern.
   *
   * Supports:
   * - * (matches anything except /)
   * - ** (matches anything including /)
   * - ? (matches single character except /)
   * - trailing / (directory-only match)
   * - leading / (root-relative)
   */
  private _matches(filePath: string, pattern: string): boolean {
    // Normalize to forward slashes
    const normalized = filePath.replace(/\\/g, '/');

    // Handle trailing slash: directory-only match
    // The pattern matches if it's a directory name OR any path within it
    if (pattern.endsWith('/')) {
      const dirPattern = pattern.slice(0, -1);
      const segments = normalized.split('/');
      // Check if any segment matches the directory name
      // or if the path starts with dirPattern/
      if (segments[0] === dirPattern || normalized.startsWith(dirPattern + '/')) {
        return true;
      }
      return false;
    }

    // Handle leading / (root-relative only)
    if (pattern.startsWith('/')) {
      const relativePattern = pattern.slice(1);
      return this._globMatch(normalized, relativePattern);
    }

    // Non-root-relative: match against any path segment
    // Split path into segments and try matching from each position
    const segments = normalized.split('/');
    for (let i = 0; i < segments.length; i++) {
      const subPath = segments.slice(i).join('/');
      if (this._globMatch(subPath, pattern)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Simple glob matcher for gitignore patterns.
   * Converts gitignore patterns to regex for matching.
   */
  private _globMatch(str: string, pattern: string): boolean {
    // Build regex from pattern
    let regexStr = '^';

    let i = 0;
    while (i < pattern.length) {
      const ch = pattern[i];

      if (ch === '*' && pattern[i + 1] === '*') {
        // ** matches any number of path segments
        // If followed by /, match **/ or trailing **
        if (i + 2 < pattern.length && pattern[i + 2] === '/') {
          regexStr += '(.*/)?';
          i += 3; // skip **/
        } else {
          // trailing ** or ** followed by other chars
          if (i + 2 >= pattern.length) {
            // Trailing **
            regexStr += '.*';
          } else {
            regexStr += '.*';
          }
          i += 2;
        }
      } else if (ch === '*') {
        // Single * matches anything except /
        regexStr += '[^/]*';
        i += 1;
      } else if (ch === '?') {
        // Single ? matches any single character except /
        regexStr += '[^/]';
        i += 1;
      } else if (ch === '.') {
        regexStr += '\\.';
        i += 1;
      } else if ('+(){}[]|^$'.includes(ch)) {
        regexStr += '\\' + ch;
        i += 1;
      } else {
        regexStr += ch;
        i += 1;
      }
    }

    regexStr += '$';

    try {
      const regex = new RegExp(regexStr);
      return regex.test(str);
    } catch {
      return false;
    }
  }
}
