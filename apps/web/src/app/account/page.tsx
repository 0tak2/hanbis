import type { Metadata } from 'next';
import { AccountOverview } from '../../components/account-overview';
import { AccountHanbiLikes } from '../../components/account-hanbi-likes';

export const metadata: Metadata = { title: '내 계정' };

export default function AccountPage() {
  return <AccountOverview><AccountHanbiLikes /></AccountOverview>;
}
