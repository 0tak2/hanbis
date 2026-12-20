import type { Metadata } from 'next';
import { AccountOverview } from '../../../components/account-overview';

export const metadata: Metadata = { title: '계정 관리' };

export default function AccountSettingsPage() {
  return <AccountOverview settings />;
}
