import { type ReactNode } from 'react';

interface IdeShellProps {
  topbar: ReactNode;
  fileTree: ReactNode;
  mainContent: ReactNode;
  chatPanel: ReactNode;
}

export function IdeShell({ topbar, fileTree, mainContent, chatPanel }: IdeShellProps) {
  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--color-bg)] overflow-hidden">
      {topbar}
      <div className="flex-1 flex overflow-hidden">
        {fileTree}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-hidden">{mainContent}</div>
          <div
            className="border-t border-[var(--color-border)] shrink-0"
            style={{ minHeight: 'var(--chat-min-height)' }}
          >
            {chatPanel}
          </div>
        </div>
      </div>
    </div>
  );
}
