import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Providers } from './providers';

const pretendard = localFont({
  src: [
    { path: '../../../api/assets/fonts/Pretendard-Regular.otf', weight: '400' },
    { path: '../../../api/assets/fonts/Pretendard-Bold.otf', weight: '700' },
  ],
  variable: '--font-pretendard',
  display: 'swap',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:3000'),
  title: { default: '한비 · 오늘의 식단', template: '%s · 한비' },
  description: '한식 뷔페 매장의 오늘 식단과 날짜별 식단 이력',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko" className={pretendard.variable} data-astryx-theme="hanbis"><body><Providers>{children}</Providers></body></html>;
}
