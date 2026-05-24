'use client';

import { IdeShell } from '@/gui/components/layout/ide-shell';
import { Topbar } from '@/gui/components/layout/topbar';
import { FileTree } from '@/gui/components/layout/file-tree';
import { ChatPanel } from '@/gui/components/chat/chat-panel';
import { DiffPanel } from '@/gui/components/diff/diff-panel';
import { InputArea } from '@/gui/components/input/input-area';
import { ModeBadge } from '@/gui/components/input/mode-badge';
import { useAgent } from '@/gui/hooks/use-agent';
import { useDiff } from '@/gui/hooks/use-diff';
import { useTheme } from '@/gui/hooks/use-theme';
import type { FileNode } from '@/context/file-indexer';

const EMPTY_FILES: FileNode[] = [];

export default function HomePage() {
  const { theme, toggle: toggleTheme } = useTheme();
  const agent = useAgent();
  const diff = useDiff();

  return (
    <IdeShell
      topbar={
        <Topbar
          agentState={agent.state}
          tokenUsed={agent.tokenUsed}
          tokenMax={200000}
          theme={theme}
          onThemeChange={(t) => {
            if (t !== theme) toggleTheme();
          }}
        />
      }
      fileTree={
        <FileTree
          files={EMPTY_FILES}
          onSelectFile={() => {}}
        />
      }
      mainContent={
        <DiffPanel
          changes={diff.changes}
          activeIndex={diff.activeIndex}
          pendingCount={diff.pendingCount}
          onSelectFile={diff.setActive}
          onAccept={diff.accept}
          onReject={diff.reject}
          onAcceptAll={diff.acceptAll}
        />
      }
      chatPanel={
        <div className="flex flex-col h-full">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-[var(--color-border)]">
            <span className="text-sm font-medium text-[var(--color-fg)]">对话</span>
            <ModeBadge state={agent.state} />
          </div>
          <div className="flex-1 overflow-hidden">
            <ChatPanel
              messages={agent.messages}
              streamingContent={agent.streamingContent}
              isStreaming={agent.isStreaming}
              interrupt={agent.interrupt}
              onApprovePlan={agent.approvePlan}
              onApproveDiff={agent.approveDiff}
              onRegenerate={agent.regenerate}
            />
          </div>
          <InputArea
            agentState={agent.state}
            onSend={agent.send}
            onPause={agent.pause}
            onResume={agent.resume}
            onCancel={agent.cancel}
          />
        </div>
      }
    />
  );
}
