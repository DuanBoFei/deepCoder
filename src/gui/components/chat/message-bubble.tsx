'use client';

import type { Message } from '@/gui/hooks/use-stream';

interface MessageBubbleProps {
  message: Message;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end animate-[msgIn_0.2s_ease-out]">
        <div className="max-w-[80%] rounded-lg px-4 py-2 bg-[var(--color-accent)] text-[var(--color-accent-fg)] text-sm">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start animate-[msgIn_0.2s_ease-out]">
      <div className="max-w-[85%] rounded-lg px-4 py-2 bg-[var(--color-muted)] text-[var(--color-fg)] text-sm">
        {message.content && <div className="prose prose-sm">{message.content}</div>}
      </div>
    </div>
  );
}
