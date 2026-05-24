'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import type { StreamEventPayload, InterruptEvent, PlanEvent } from '@/agent/stream-events';

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  plan?: PlanEvent['plan'] | InterruptEvent['payload'];
  toolCalls?: ToolCallState[];
  timestamp: number;
}

export interface ToolCallState {
  toolCallId: string;
  toolName: string;
  displayName: string;
  status: 'running' | 'success' | 'failed' | 'blocked';
  output?: string;
  elapsed?: number;
}

export interface UseStreamOptions {
  onInterrupt?: (event: InterruptEvent) => void;
  onDone?: (event: { tokenUsed: number; elapsed: number; changesCount: number }) => void;
  onError?: (error: string) => void;
}

function genId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function useStream(opts: UseStreamOptions = {}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const send = useCallback(
    async (input: string) => {
      if (!input.trim() || isStreaming) return;

      setIsStreaming(true);
      setError(null);
      setStreamingContent('');

      const abort = new AbortController();
      abortRef.current = abort;

      const userMsg: Message = {
        id: genId(),
        role: 'user',
        content: input,
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, userMsg]);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input }),
          signal: abort.signal,
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: 'Request failed' }));
          throw new Error(err.error ?? `HTTP ${res.status}`);
        }

        const reader = res.body?.getReader();
        if (!reader) throw new Error('No response body');

        const decoder = new TextDecoder();
        let buffer = '';
        let currentContent = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            try {
              const event: StreamEventPayload = JSON.parse(line.slice(6));
              switch (event.type) {
                case 'stream':
                  currentContent += event.token;
                  setStreamingContent(currentContent);
                  break;
                case 'status':
                  break;
                case 'tool_call':
                  setMessages((prev) => {
                    const last = prev[prev.length - 1];
                    if (last && last.role === 'assistant') {
                      return [
                        ...prev.slice(0, -1),
                        {
                          ...last,
                          toolCalls: [
                            ...(last.toolCalls ?? []),
                            {
                              toolCallId: event.toolCallId,
                              toolName: event.toolName,
                              displayName: event.displayName,
                              status: 'running' as const,
                            },
                          ],
                        },
                      ];
                    }
                    return prev;
                  });
                  break;
                case 'tool_result':
                  setMessages((prev) => {
                    const last = prev[prev.length - 1];
                    if (last && last.role === 'assistant' && last.toolCalls) {
                      return [
                        ...prev.slice(0, -1),
                        {
                          ...last,
                          toolCalls: last.toolCalls.map((tc) =>
                            tc.toolCallId === event.toolCallId
                              ? {
                                  ...tc,
                                  status: event.status,
                                  output: event.output,
                                  elapsed: event.elapsed,
                                }
                              : tc,
                          ),
                        },
                      ];
                    }
                    return prev;
                  });
                  break;
                case 'plan':
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: genId(),
                      role: 'assistant',
                      content: '',
                      plan: event.plan,
                      timestamp: Date.now(),
                    },
                  ]);
                  break;
                case 'interrupt':
                  opts.onInterrupt?.(event);
                  break;
                case 'error':
                  setError(event.message);
                  opts.onError?.(event.message);
                  break;
                case 'heartbeat':
                  break;
                case 'done':
                  if (currentContent || event.changesCount > 0) {
                    const assistantMsg: Message = {
                      id: genId(),
                      role: 'assistant',
                      content: currentContent,
                      timestamp: Date.now(),
                    };
                    setMessages((prev) => [...prev, assistantMsg]);
                  }
                  opts.onDone?.(event);
                  break;
              }
            } catch {
              // skip malformed events
            }
          }
        }

        if (currentContent) {
          setStreamingContent('');
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Unknown error';
        setError(msg);
        opts.onError?.(msg);
      } finally {
        setIsStreaming(false);
      }
    },
    [isStreaming, opts],
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { messages, streamingContent, send, cancel, isStreaming, error };
}
