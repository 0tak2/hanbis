import type { Metadata } from 'next';
import { AuthFlow } from '../../components/auth-flow';
import { AuthPage } from '../../components/auth-page';

export const metadata: Metadata = { title: '회원가입', robots: { index: false, follow: false } };

export default function SignupPage() {
  return <AuthPage><AuthFlow mode="signup" /></AuthPage>;
}
