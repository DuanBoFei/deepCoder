import type { Metadata } from 'next';
import { Providers } from '@/gui/app/providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'DeepCoder',
  description: 'AI Coding Agent',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" data-theme="dark" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
