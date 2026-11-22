import type { TodayResponse } from '@hanbis/contracts';
import { MenuLibrary } from '../components/menu-library';
import { api } from '../lib/api';

export const dynamic = 'force-dynamic';
export default async function Home() {
  return <MenuLibrary data={await api<TodayResponse>('/api/hanbis')} />;
}
