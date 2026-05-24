'use client';

import dynamic from 'next/dynamic';
import type { UnifiedDiff } from '@/tools/types';

const MonacoDiff = dynamic(() => import('@monaco-editor/react').then((m) => m.DiffEditor), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-full text-sm text-[var(--color-fg-muted)]">
      加载编辑器中...
    </div>
  ),
});

interface DiffViewerProps {
  diff: UnifiedDiff;
  language?: string;
}

function guessLanguage(filePath: string): string {
  const ext = filePath.split('.').pop() ?? '';
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'typescript',
    js: 'javascript',
    jsx: 'javascript',
    css: 'css',
    scss: 'scss',
    html: 'html',
    json: 'json',
    md: 'markdown',
    py: 'python',
    rs: 'rust',
    go: 'go',
    yaml: 'yaml',
    yml: 'yaml',
    xml: 'xml',
    sql: 'sql',
    sh: 'shell',
    bash: 'shell',
  };
  return map[ext] ?? 'plaintext';
}

export function DiffViewer({ diff, language }: DiffViewerProps) {
  const lang = language ?? guessLanguage(diff.filePath);

  return (
    <MonacoDiff
      original={diff.oldContent}
      modified={diff.newContent}
      language={lang}
      theme="vs-dark"
      options={{
        readOnly: true,
        renderSideBySide: true,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        lineNumbers: 'on',
        folding: true,
        wordWrap: 'on',
        fontSize: 13,
        fontFamily: 'var(--font-mono)',
      }}
      height="100%"
    />
  );
}
