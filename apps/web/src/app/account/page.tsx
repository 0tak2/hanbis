import type { Metadata } from 'next';
import { AccountSettings } from '../../components/account-settings';
import { AuthPage } from '../../components/auth-page';

export const metadata: Metadata = { title: '계정 설정', robots: { index: false, follow: false } };

export default function AccountPage() {
  return <AuthPage><AccountSettings /></AuthPage>;
}
