import type { Metadata } from 'next';
import { AccountSettings } from '../../../../components/account-settings';

export const metadata: Metadata = { title: '계정 탈퇴' };

export default function WithdrawSettingsPage() {
  return <AccountSettings section="withdraw" />;
}
