import type { Metadata } from 'next';
import { AuthFlow } from '../../components/auth-flow';
import { AuthPage } from '../../components/auth-page';

export const metadata: Metadata = { title: '로그인', robots: { index: false, follow: false } };

export default function LoginPage() {
  return <AuthPage><AuthFlow mode="login" /></AuthPage>;
}
