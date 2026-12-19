import type { Metadata } from 'next';
import { AuthFlow } from '../../components/auth-flow';
import { AuthPage } from '../../components/auth-page';

export const metadata: Metadata = { title: '비밀번호 재설정', robots: { index: false, follow: false } };

export default function PasswordResetPage() {
  return <AuthPage><AuthFlow mode="password-reset" /></AuthPage>;
}
