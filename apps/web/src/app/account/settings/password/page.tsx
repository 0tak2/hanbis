import type { Metadata } from 'next';
import { AccountSettings } from '../../../../components/account-settings';

export const metadata: Metadata = { title: '비밀번호 변경' };

export default function PasswordSettingsPage() {
  return <AccountSettings section="password" />;
}
