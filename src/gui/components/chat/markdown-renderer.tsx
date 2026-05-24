'use client';

import { remark } from 'remark';
import remarkHtml from 'remark-html';

interface MarkdownRendererProps {
  content: string;
}

function renderMarkdown(md: string): string {
  const result = remark().use(remarkHtml).processSync(md);
  return String(result);
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const html = renderMarkdown(content);
  return (
    <div
      className="prose prose-sm max-w-none text-[var(--color-fg)]"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
