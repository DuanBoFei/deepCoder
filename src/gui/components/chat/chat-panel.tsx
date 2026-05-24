'use client';

import { useRef, useEffect } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { Message, ToolCallState } from '@/gui/hooks/use-stream';
import type { InterruptEvent } from '@/agent/stream-events';
import { MessageBubble } from '@/gui/components/chat/message-bubble';
import { PlanCard } from '@/gui/components/chat/plan-card';
import { ToolCallCard } from '@/gui/components/chat/tool-call-card';
import { MarkdownRenderer } from '@/gui/components/chat/markdown-renderer';

interface ChatPanelProps {
  messages: Message[];
  streamingContent: string;
  isStreaming: boolean;
  interrupt: InterruptEvent | null;
  onApprovePlan: (decision: 'approved' | 'rejected' | 'modified', modifiedMarkdown?: string) => void;
  onApproveDiff: (changeId: string, decision: 'accepted' | 'rejected', applyToAll?: boolean) => void;
  onRegenerate: () => void;
}

function MessageRow({
  msg,
  onApprovePlan,
  onRegenerate,
}: {
  msg: Message;
  onApprovePlan: (decision: 'approved' | 'rejected' | 'modified', modifiedMarkdown?: string) => void;
  onRegenerate: () => void;
}) {
  return (
    <div className="space-y-2">
      <MessageBubble message={msg} />
      {msg.plan && 'steps' in msg.plan && (
        <PlanCard
          plan={msg.plan}
          onApprove={() => onApprovePlan('approved')}
          onReject={() => onApprovePlan('rejected')}
          onModify={(md) => onApprovePlan('modified', md)}
          onRegenerate={onRegenerate}
        />
      )}
      {msg.toolCalls && msg.toolCalls.length > 0 && (
        <div className="space-y-1 pl-8">
          {msg.toolCalls.map((tc: ToolCallState) => (
            <ToolCallCard key={tc.toolCallId} toolCall={tc} />
          ))}
        </div>
      )}
    </div>
  );
}

export function ChatPanel({
  messages,
  streamingContent,
  isStreaming,
  interrupt,
  onApprovePlan,
  onRegenerate,
}: ChatPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const shouldVirtualize = messages.length > 500;
  const virtualizer = useVirtualizer({
    count: shouldVirtualize ? messages.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 80,
    overscan: 5,
  });

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (shouldVirtualize) {
      virtualizer.scrollToIndex(messages.length - 1, { align: 'end' });
    } else {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, streamingContent, shouldVirtualize, virtualizer]);

  const renderMessages = () => {
    if (shouldVirtualize) {
      const virtualItems = virtualizer.getVirtualItems();
      return (
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {virtualItems.map((virtualItem) => {
            const msg = messages[virtualItem.index];
            return (
              <div
                key={msg.id}
                data-index={virtualItem.index}
                ref={virtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualItem.start}px)`,
                }}
              >
                <MessageRow
                  msg={msg}
                  onApprovePlan={onApprovePlan}
                  onRegenerate={onRegenerate}
                />
              </div>
            );
          })}
        </div>
      );
    }

    return messages.map((msg) => (
      <div key={msg.id} className="space-y-2">
        <MessageBubble message={msg} />
        {msg.plan && 'steps' in msg.plan && (
          <PlanCard
            plan={msg.plan}
            onApprove={() => onApprovePlan('approved')}
            onReject={() => onApprovePlan('rejected')}
            onModify={(md) => onApprovePlan('modified', md)}
            onRegenerate={onRegenerate}
          />
        )}
        {msg.toolCalls && msg.toolCalls.length > 0 && (
          <div className="space-y-1 pl-8">
            {msg.toolCalls.map((tc: ToolCallState) => (
              <ToolCallCard key={tc.toolCallId} toolCall={tc} />
            ))}
          </div>
        )}
      </div>
    ));
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-3"
      >
        {messages.length === 0 && !isStreaming && (
          <div className="flex items-center justify-center h-full text-sm text-[var(--color-fg-muted)]">
            输入任务描述开始...
          </div>
        )}

        {renderMessages()}

        {streamingContent && (
          <div className="animate-[msgIn_0.15s_ease-out]">
            <div className="max-w-[85%] rounded-lg px-4 py-2 bg-[var(--color-muted)] text-sm">
              <MarkdownRenderer content={streamingContent} />
            </div>
          </div>
        )}

        {isStreaming && !streamingContent && (
          <div className="flex items-center gap-2 text-sm text-[var(--color-fg-muted)] pl-4">
            <span className="h-2 w-2 rounded-full bg-[var(--color-accent)] animate-blink" />
            思考中...
          </div>
        )}

        {interrupt && interrupt.gate === 'file_write_approval' && (
          <div className="p-3 rounded-lg border border-[var(--color-warn)] bg-[var(--color-warn-bg)] text-sm">
            <p className="font-medium text-[var(--color-warn)]">审批待处理</p>
            <p className="text-[var(--color-fg-muted)] text-xs mt-1">
              等待审批文件写入操作
            </p>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
