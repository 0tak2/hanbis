import type { Metadata } from 'next';
import { AccountOverview } from '../../components/account-overview';

export const metadata: Metadata = { title: '내 계정' };

export default function AccountPage() {
  return <AccountOverview />;
}
