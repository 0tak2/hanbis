import type { Metadata } from 'next';
import { AuthFlow } from '../../components/auth-flow';
import { AuthPage } from '../../components/auth-page';

export const metadata: Metadata = { title: '계정 복구', robots: { index: false, follow: false } };

export default function RecoveryPage() {
  return <AuthPage><AuthFlow mode="recovery" /></AuthPage>;
}
