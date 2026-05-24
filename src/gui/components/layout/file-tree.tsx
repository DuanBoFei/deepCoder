'use client';

import { useState, useCallback } from 'react';
import type { FileNode } from '@/context/file-indexer';

interface FileTreeProps {
  files: FileNode[];
  activeFile?: string;
  onSelectFile: (filePath: string) => void;
  modifiedFiles?: Set<string>;
}

function getIcon(node: FileNode, expanded: boolean): string {
  if (node.type === 'folder') {
    return expanded ? '▾' : '▸';
  }
  const ext = node.name.split('.').pop() ?? '';
  switch (ext) {
    case 'ts':
    case 'tsx':
    case 'js':
    case 'jsx':
      return '';
    case 'css':
    case 'scss':
      return '';
    case 'json':
      return '';
    case 'md':
      return '';
    default:
      return '';
  }
}

interface TreeNodeProps {
  node: FileNode;
  depth: number;
  activeFile?: string;
  onSelectFile: (filePath: string) => void;
  modifiedFiles: Set<string>;
}

function TreeNode({ node, depth, activeFile, onSelectFile, modifiedFiles }: TreeNodeProps) {
  const [expanded, setExpanded] = useState(depth < 1);
  const isActive = activeFile === node.path;
  const isModified = modifiedFiles.has(node.path);
  const isFolder = node.type === 'folder';

  const handleClick = useCallback(() => {
    if (isFolder) {
      setExpanded((prev) => !prev);
    } else {
      onSelectFile(node.path);
    }
  }, [isFolder, node.path, onSelectFile]);

  return (
    <li>
      <div
        role="treeitem"
        aria-expanded={isFolder ? expanded : undefined}
        aria-selected={isActive}
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleClick();
          }
        }}
        className={`flex items-center gap-1 cursor-pointer px-2 py-1 text-sm select-none rounded-sm transition-colors ${
          isActive
            ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
            : 'text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)]'
        }`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
      >
        <span className="w-4 h-4 inline-flex items-center justify-center text-xs font-mono shrink-0">
          {getIcon(node, expanded)}
        </span>
        <span className="truncate">{node.name}</span>
        {isModified && (
          <span className="ml-auto w-1.5 h-1.5 rounded-full bg-[var(--color-accent)]" />
        )}
      </div>
      {isFolder && expanded && node.children && (
        <ul role="group">
          {node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              activeFile={activeFile}
              onSelectFile={onSelectFile}
              modifiedFiles={modifiedFiles}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function FileTree({ files, activeFile, onSelectFile, modifiedFiles }: FileTreeProps) {
  return (
    <nav
      style={{ width: 'var(--filetree-width)' }}
      className="shrink-0 border-r border-[var(--color-border)] bg-[var(--color-surface)] overflow-y-auto"
    >
      <div className="px-3 py-2 text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-wide">
        文件
      </div>
      <ul role="tree" className="pb-2">
        {files.map((node) => (
          <TreeNode
            key={node.path}
            node={node}
            depth={0}
            activeFile={activeFile}
            onSelectFile={onSelectFile}
            modifiedFiles={modifiedFiles ?? new Set()}
          />
        ))}
      </ul>
    </nav>
  );
}
