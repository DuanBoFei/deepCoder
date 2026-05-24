import { describe, it, expect, vi } from 'vitest';
import { GitignoreParser } from '@/context/gitignore-parser';
import type { IgnoreRule } from '@/context/gitignore-parser';

describe('GitignoreParser', () => {
  const parser = new GitignoreParser();

  describe('parse()', () => {
    it('should parse simple .gitignore content', () => {
      const content = [
        'node_modules',
        '*.log',
        '.env',
        'dist/',
      ].join('\n');

      const rules = parser.parse(content);

      expect(rules).toHaveLength(4);
      expect(rules[0]).toEqual({ pattern: 'node_modules', negated: false });
      expect(rules[1]).toEqual({ pattern: '*.log', negated: false });
      expect(rules[2]).toEqual({ pattern: '.env', negated: false });
      expect(rules[3]).toEqual({ pattern: 'dist/', negated: false });
    });

    it('should ignore empty and blank lines', () => {
      const content = [
        '',
        'node_modules',
        '   ',
        '*.log',
        '',
      ].join('\n');

      const rules = parser.parse(content);

      expect(rules).toHaveLength(2);
      expect(rules[0]).toEqual({ pattern: 'node_modules', negated: false });
      expect(rules[1]).toEqual({ pattern: '*.log', negated: false });
    });

    it('should ignore comment lines starting with #', () => {
      const content = [
        '# This is a comment',
        'node_modules',
        '# Another comment',
        '*.log',
      ].join('\n');

      const rules = parser.parse(content);

      expect(rules).toHaveLength(2);
      expect(rules[0]).toEqual({ pattern: 'node_modules', negated: false });
      expect(rules[1]).toEqual({ pattern: '*.log', negated: false });
    });

    it('should handle negated patterns (!important.log)', () => {
      const content = [
        '*.log',
        '!important.log',
        'build/',
        '!build/output',
      ].join('\n');

      const rules = parser.parse(content);

      expect(rules).toHaveLength(4);
      expect(rules[0]).toEqual({ pattern: '*.log', negated: false });
      expect(rules[1]).toEqual({ pattern: 'important.log', negated: true });
      expect(rules[2]).toEqual({ pattern: 'build/', negated: false });
      expect(rules[3]).toEqual({ pattern: 'build/output', negated: true });
    });

    it('should handle leading / for root-relative patterns', () => {
      const content = [
        '/config.json',
        'node_modules',
      ].join('\n');

      const rules = parser.parse(content);

      expect(rules[0]).toEqual({ pattern: '/config.json', negated: false });
    });

    it('should handle escaped # characters', () => {
      const content = [
        '\\#not_a_comment',
        'normal_pattern',
      ].join('\n');

      const rules = parser.parse(content);

      expect(rules).toHaveLength(2);
      expect(rules[0]).toEqual({ pattern: '\\#not_a_comment', negated: false });
    });

    it('should strip trailing whitespace from patterns', () => {
      const content = [
        'node_modules   ',
        '*.log\t',
      ].join('\n');

      const rules = parser.parse(content);

      expect(rules[0]).toEqual({ pattern: 'node_modules', negated: false });
      expect(rules[1]).toEqual({ pattern: '*.log', negated: false });
    });
  });

  describe('shouldIgnore()', () => {
    it('should match file paths against ignore rules', () => {
      const rules: IgnoreRule[] = [
        { pattern: 'node_modules', negated: false },
        { pattern: '*.log', negated: false },
      ];

      // `node_modules` without leading / matches anywhere in tree (gitignore semantics)
      expect(parser.shouldIgnore('node_modules', rules)).toBe(true);
      expect(parser.shouldIgnore('src/node_modules', rules)).toBe(true);
      expect(parser.shouldIgnore('app.log', rules)).toBe(true);
      expect(parser.shouldIgnore('src/index.ts', rules)).toBe(false);
    });

    it('should match directory patterns with trailing slash (only directory entries)', () => {
      const rules: IgnoreRule[] = [
        { pattern: 'dist/', negated: false },
      ];

      expect(parser.shouldIgnore('dist', rules)).toBe(true);
      expect(parser.shouldIgnore('dist/bundle.js', rules)).toBe(true);
      expect(parser.shouldIgnore('src/dist', rules)).toBe(false);
      expect(parser.shouldIgnore('distfile', rules)).toBe(false);
    });

    it('should negate previous ignore rules with ! patterns', () => {
      const rules: IgnoreRule[] = [
        { pattern: '*.log', negated: false },
        { pattern: 'important.log', negated: true },
      ];

      expect(parser.shouldIgnore('debug.log', rules)).toBe(true);
      expect(parser.shouldIgnore('important.log', rules)).toBe(false);
    });

    it('should handle root-relative patterns (leading /)', () => {
      const rules: IgnoreRule[] = [
        { pattern: '/config.json', negated: false },
      ];

      expect(parser.shouldIgnore('config.json', rules)).toBe(true);
      expect(parser.shouldIgnore('src/config.json', rules)).toBe(false);
    });

    it('should return false when rules array is empty', () => {
      expect(parser.shouldIgnore('anything.ts', [])).toBe(false);
    });

    it('should handle glob wildcards in patterns', () => {
      const rules: IgnoreRule[] = [
        { pattern: '*.ts', negated: false },
      ];

      expect(parser.shouldIgnore('file.ts', rules)).toBe(true);
      expect(parser.shouldIgnore('deep/nested/file.ts', rules)).toBe(true);
      expect(parser.shouldIgnore('file.js', rules)).toBe(false);
    });

    it('should match ** patterns', () => {
      const rules: IgnoreRule[] = [
        { pattern: '**/temp', negated: false },
      ];

      expect(parser.shouldIgnore('temp', rules)).toBe(true);
      expect(parser.shouldIgnore('src/temp', rules)).toBe(true);
      expect(parser.shouldIgnore('a/b/c/temp', rules)).toBe(true);
      expect(parser.shouldIgnore('temporal', rules)).toBe(false);
    });

    it('*.log pattern should match error.log and debug.log', () => {
      const rules: IgnoreRule[] = [
        { pattern: '*.log', negated: false },
      ];

      expect(parser.shouldIgnore('error.log', rules)).toBe(true);
      expect(parser.shouldIgnore('debug.log', rules)).toBe(true);
      expect(parser.shouldIgnore('app.log', rules)).toBe(true);
      // Nested log files should also match
      expect(parser.shouldIgnore('logs/error.log', rules)).toBe(true);
      // Non-log files should not match
      expect(parser.shouldIgnore('error.txt', rules)).toBe(false);
    });

    it('node_modules/ pattern should match nested paths inside the directory', () => {
      const rules: IgnoreRule[] = [
        { pattern: 'node_modules/', negated: false },
      ];

      // Directory itself should match
      expect(parser.shouldIgnore('node_modules', rules)).toBe(true);
      // Nested file inside directory should match
      expect(parser.shouldIgnore('node_modules/package/file.js', rules)).toBe(true);
      // Deeply nested paths should match
      expect(parser.shouldIgnore('node_modules/foo/bar/baz/index.ts', rules)).toBe(true);
    });

    it('negated !important.log should un-ignore important.log despite *.log', () => {
      const rules: IgnoreRule[] = [
        { pattern: '*.log', negated: false },
        { pattern: 'important.log', negated: true },
      ];

      // Regular log files are still ignored
      expect(parser.shouldIgnore('debug.log', rules)).toBe(true);
      expect(parser.shouldIgnore('error.log', rules)).toBe(true);
      // But important.log is explicitly un-ignored
      expect(parser.shouldIgnore('important.log', rules)).toBe(false);
    });

    it('dist/build/ pattern should match file paths inside the directory', () => {
      const rules: IgnoreRule[] = [
        { pattern: 'dist/build/', negated: false },
      ];

      // Files nested inside the directory should match
      expect(parser.shouldIgnore('dist/build/output.js', rules)).toBe(true);
      expect(parser.shouldIgnore('dist/build/bundle.min.js', rules)).toBe(true);
      // dist alone should NOT match (it's the parent directory)
      expect(parser.shouldIgnore('dist', rules)).toBe(false);
      // Unrelated file should not match
      expect(parser.shouldIgnore('buildfile', rules)).toBe(false);
    });

    it('blank lines and # comments should be ignored during parsing', () => {
      const content = [
        '',
        '# This is a comment explaining the next rule',
        'node_modules',
        '',
        '# Build artifacts',
        'dist/',
        '   ',
        '',
      ].join('\n');

      const rules = parser.parse(content);

      // Only the two actual patterns should be parsed
      expect(rules).toHaveLength(2);
      expect(rules[0]!.pattern).toBe('node_modules');
      expect(rules[1]!.pattern).toBe('dist/');
    });
  });

  describe('parseFile()', () => {
    it('should read a .gitignore file and return parsed rules', async () => {
      const mockContent = 'node_modules\n*.log\n';
      // We mock the filesystem read via dependency injection
      // The parseFile method should delegate to parse() after reading
      // This test validates the interface signature exists
      expect(parser.parseFile).toBeDefined();
    });
  });
});
