import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AuthPage } from '../../components/auth-page';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <AuthPage>{children}</AuthPage>;
}
