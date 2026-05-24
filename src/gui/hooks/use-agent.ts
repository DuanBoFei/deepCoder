'use client';

import { useState, useCallback } from 'react';
import { useStream, type Message } from '@/gui/hooks/use-stream';
import type { TaskState } from '@/lib/types';
import type { InterruptEvent } from '@/agent/stream-events';

interface AgentSession {
  taskId: string | null;
  state: TaskState;
  messages: Message[];
  streamingContent: string;
  isStreaming: boolean;
  error: string | null;
  interrupt: InterruptEvent | null;
  changesCount: number;
  tokenUsed: number;
  send: (input: string) => Promise<void>;
  approvePlan: (decision: 'approved' | 'rejected' | 'modified', modifiedMarkdown?: string) => Promise<void>;
  approveDiff: (changeId: string, decision: 'accepted' | 'rejected', applyToAll?: boolean) => Promise<void>;
  regenerate: () => Promise<void>;
  pause: () => void;
  resume: () => void;
  cancel: () => void;
}

export function useAgent(): AgentSession {
  const [state, setState] = useState<TaskState>('idle');
  const [interrupt, setInterrupt] = useState<InterruptEvent | null>(null);
  const [changesCount, setChangesCount] = useState(0);
  const [tokenUsed, setTokenUsed] = useState(0);

  const { messages, streamingContent, send: streamSend, cancel: streamCancel, isStreaming, error } = useStream({
    onInterrupt: setInterrupt,
    onDone: (event) => {
      setState('completed');
      setChangesCount(event.changesCount);
      setTokenUsed((prev) => prev + event.tokenUsed);
    },
    onError: () => setState('failed'),
  });

  const send = useCallback(
    async (input: string) => {
      setState('planning');
      setInterrupt(null);
      await streamSend(input);
    },
    [streamSend],
  );

  const approvePlan = useCallback(
    async (decision: 'approved' | 'rejected' | 'modified', modifiedMarkdown?: string) => {
      if (!interrupt || interrupt.gate !== 'plan_approval') return;

      const res = await fetch('/api/approve/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: interrupt.requestId,
          decision,
          ...(modifiedMarkdown ? { modifiedMarkdown } : {}),
        }),
      });

      if (res.ok) {
        const body = await res.json();
        setState(body.nextState as TaskState);
        setInterrupt(null);
      }
    },
    [interrupt],
  );

  const approveDiff = useCallback(
    async (changeId: string, decision: 'accepted' | 'rejected', applyToAll?: boolean) => {
      const res = await fetch('/api/approve/diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ changeId, decision, ...(applyToAll !== undefined ? { applyToAll } : {}) }),
      });

      if (res.ok) {
        const body = await res.json();
        if (body.allApproved) {
          setState('acting');
        }
      }
    },
    [],
  );

  const pause = useCallback(() => {
    setState('paused');
    streamCancel();
  }, [streamCancel]);

  const resume = useCallback(() => {
    // Resume via re-sending last user message
    setState('acting');
  }, []);

  const cancel = useCallback(() => {
    streamCancel();
    setState('idle');
  }, [streamCancel]);

  const regenerate = useCallback(async () => {
    const lastUserMsg = messages.findLast((m) => m.role === 'user');
    if (lastUserMsg) {
      setState('planning');
      setInterrupt(null);
      await streamSend(lastUserMsg.content);
    }
  }, [messages, streamSend]);

  return {
    taskId: null,
    state,
    messages,
    streamingContent,
    isStreaming,
    error,
    interrupt,
    changesCount,
    tokenUsed,
    send,
    approvePlan,
    approveDiff,
    regenerate,
    pause,
    resume,
    cancel,
  };
}
