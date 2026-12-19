import type { Metadata } from 'next';
import { AccountSettings } from '../../../../components/account-settings';

export const metadata: Metadata = { title: '닉네임 변경' };

export default function NicknameSettingsPage() {
  return <AccountSettings section="nickname" />;
}
