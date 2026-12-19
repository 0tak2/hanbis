import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'hanbis · 오늘의 식단', template: '%s · hanbis' },
  description: '직장인을 위한 한식 뷔페의 오늘 식단과 날짜별 식단 이력',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko"><body><Providers>{children}</Providers></body></html>;
}
