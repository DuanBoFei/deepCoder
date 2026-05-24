'use client';

import { useState, useCallback, type KeyboardEvent } from 'react';
import { Button } from '@/gui/components/ui/button';
import { Textarea } from '@/gui/components/ui/input';
import type { TaskState } from '@/lib/types';

const TASK_MAX_LENGTH = 2000;

interface InputAreaProps {
  agentState: TaskState;
  onSend: (input: string) => void;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
}

export function InputArea({ agentState, onSend, onPause, onResume, onCancel }: InputAreaProps) {
  const [value, setValue] = useState('');
  const isBusy = agentState === 'planning' || agentState === 'acting';
  const isPaused = agentState === 'paused';

  const handleSend = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > TASK_MAX_LENGTH) return;
    onSend(trimmed);
    setValue('');
  }, [value, onSend]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  return (
    <div className="flex items-end gap-2 p-3 bg-[var(--color-surface)] border-t border-[var(--color-border)]">
      <div className="flex-1">
        <Textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="描述你想做的任务..."
          maxChars={TASK_MAX_LENGTH}
          disabled={isBusy || isPaused}
          className="min-h-[56px] max-h-[120px] resize-none"
        />
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {isBusy ? (
          <>
            <Button variant="outline" size="sm" onClick={onPause}>
              暂停
            </Button>
            <Button variant="danger" size="sm" onClick={onCancel}>
              取消
            </Button>
          </>
        ) : isPaused ? (
          <>
            <Button variant="primary" size="sm" onClick={onResume}>
              继续
            </Button>
            <Button variant="danger" size="sm" onClick={onCancel}>
              取消
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            size="sm"
            onClick={handleSend}
            disabled={!value.trim() || value.length > TASK_MAX_LENGTH}
          >
            发送
          </Button>
        )}
      </div>
    </div>
  );
}
