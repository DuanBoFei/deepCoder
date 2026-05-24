import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FileIndexer } from '@/context/file-indexer';
import type { FileNode } from '@/context/file-indexer';
import type { ReaddirFn } from '@/context/file-indexer';

function createMockDirent(name: string, isDirectory: boolean) {
  return {
    name,
    isDirectory: () => isDirectory,
    isFile: () => !isDirectory,
  };
}

function createMockReaddir(
  ...dirEntries: Array<Array<ReturnType<typeof createMockDirent>>>
) {
  const mock = vi.fn();
  for (const entries of dirEntries) {
    mock.mockResolvedValueOnce(entries);
  }
  return mock;
}

describe('FileIndexer', () => {
  let readdirMock: ReturnType<typeof createMockReaddir>;

  describe('scan()', () => {
    it('should return FileNode tree structure for a flat directory', async () => {
      readdirMock = createMockReaddir([
        createMockDirent('index.ts', false),
        createMockDirent('utils.ts', false),
        createMockDirent('README.md', false),
      ]);
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      const result = await indexer.scan('/project/src');

      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({
        name: 'index.ts',
        type: 'file',
        path: '/project/src/index.ts',
      });
      expect(result[1]).toEqual({
        name: 'utils.ts',
        type: 'file',
        path: '/project/src/utils.ts',
      });
      expect(result[2]).toEqual({
        name: 'README.md',
        type: 'file',
        path: '/project/src/README.md',
      });
    });

    it('should build nested folder structure with children', async () => {
      readdirMock = createMockReaddir(
        [
          createMockDirent('src', true),
          createMockDirent('package.json', false),
        ],
        [
          createMockDirent('index.ts', false),
          createMockDirent('components', true),
        ],
        [
          createMockDirent('Button.tsx', false),
          createMockDirent('Modal.tsx', false),
        ],
      );
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      const result = await indexer.scan('/project');

      expect(result).toHaveLength(2);
      expect(result[1].name).toBe('package.json');

      const srcFolder = result[0];
      expect(srcFolder.type).toBe('folder');
      expect(srcFolder.children).toBeDefined();
      expect(srcFolder.children!).toHaveLength(2);

      const components = srcFolder.children![1];
      expect(components.type).toBe('folder');
      expect(components.children!).toHaveLength(2);
      expect(components.children![0].name).toBe('Button.tsx');
      expect(components.children![1].name).toBe('Modal.tsx');
    });

    it('should handle empty directory', async () => {
      readdirMock = createMockReaddir([]);
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      const result = await indexer.scan('/empty');

      expect(result).toEqual([]);
    });

    it('should set correct path for nested items', async () => {
      readdirMock = createMockReaddir(
        [createMockDirent('lib', true)],
        [createMockDirent('helper.ts', false)],
      );
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      const result = await indexer.scan('/project');

      expect(result[0].path).toBe('/project/lib');
      expect(result[0].children![0].path).toBe('/project/lib/helper.ts');
    });

    it('should respect maxDepth option', async () => {
      readdirMock = createMockReaddir(
        [createMockDirent('nested', true)],
        [createMockDirent('deep', true)],
      );
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      // maxDepth = 1 means: scan root (depth 0), then one level deep (depth 1)
      const result = await indexer.scan('/project', { maxDepth: 1 });

      expect(result).toHaveLength(1);
      expect(result[0].type).toBe('folder');
      expect(result[0].children).toBeDefined();
      expect(result[0].children!).toHaveLength(1);
      expect(result[0].children![0].name).toBe('deep');
      expect(result[0].children![0].children).toHaveLength(0);
    });
  });

  describe('glob()', () => {
    it('should match files with **/*.ts pattern', async () => {
      readdirMock = createMockReaddir(
        [
          createMockDirent('src', true),
          createMockDirent('root.ts', false),
        ],
        [
          createMockDirent('index.ts', false),
          createMockDirent('utils', true),
        ],
        [
          createMockDirent('helper.ts', false),
        ],
      );
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      const result = await indexer.glob('**/*.ts', '/project');

      expect(result).toHaveLength(3);
      expect(result).toContain('/project/root.ts');
      expect(result).toContain('/project/src/index.ts');
      expect(result).toContain('/project/src/utils/helper.ts');
    });

    it('should match src/**/*.ts pattern', async () => {
      readdirMock = createMockReaddir(
        [
          createMockDirent('src', true),
          createMockDirent('root.js', false),
        ],
        [
          createMockDirent('index.ts', false),
          createMockDirent('lib', true),
        ],
        [
          createMockDirent('util.ts', false),
        ],
      );
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      const result = await indexer.glob('src/**/*.ts', '/project');

      expect(result).toHaveLength(2);
      expect(result).toContain('/project/src/index.ts');
      expect(result).toContain('/project/src/lib/util.ts');
      expect(result).not.toContain('/project/root.js');
    });

    it('should match single * wildcard in glob', async () => {
      readdirMock = createMockReaddir([
        createMockDirent('test.spec.ts', false),
        createMockDirent('app.page.tsx', false),
        createMockDirent('README.md', false),
      ]);
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      const result = await indexer.glob('*.ts', '/project');

      expect(result).toHaveLength(1);
      expect(result).toContain('/project/test.spec.ts');
    });

    it('should return empty array for no matches', async () => {
      readdirMock = createMockReaddir([
        createMockDirent('README.md', false),
        createMockDirent('Dockerfile', false),
      ]);
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      const result = await indexer.glob('*.ts', '/project');

      expect(result).toEqual([]);
    });
  });

  describe('.gitignore integration', () => {
    it('should skip ignored files during scan', async () => {
      readdirMock = createMockReaddir(
        [
          createMockDirent('src', true),
          createMockDirent('node_modules', true),
          createMockDirent('.env', false),
          createMockDirent('index.ts', false),
        ],
        [
          createMockDirent('app.ts', false),
          createMockDirent('debug.log', false),
        ],
      );
      const indexer = new FileIndexer({ readdir: readdirMock as any });

      const gitignoreRules = [
        { pattern: 'node_modules', negated: false },
        { pattern: '.env', negated: false },
        { pattern: '*.log', negated: false },
      ];

      const result = await indexer.scan('/project', { ignoreRules: gitignoreRules });

      // node_modules and .env should be excluded
      expect(result).toHaveLength(2); // src and index.ts
      const names = result.map((n: FileNode) => n.name);
      expect(names).toContain('src');
      expect(names).toContain('index.ts');
      expect(names).not.toContain('node_modules');
      expect(names).not.toContain('.env');

      // Inside src, debug.log should be excluded
      const srcFolder = result.find((n: FileNode) => n.name === 'src')!;
      expect(srcFolder.children).toHaveLength(1);
      expect(srcFolder.children![0].name).toBe('app.ts');
    });
  });
});
