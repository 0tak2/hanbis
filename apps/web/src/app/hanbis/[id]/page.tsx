import type { Hanbi, MenuPage } from '@hanbis/contracts';
import { notFound } from 'next/navigation';
import { MenuDetail } from '../../../components/menu-detail';
import { api } from '../../../lib/api';

export const dynamic = 'force-dynamic';
export default async function HanbiPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id)) notFound();
  const [hanbi, initial] = await Promise.all([
    api<Hanbi>(`/api/hanbis/${id}`), api<MenuPage>(`/api/hanbis/${id}/menus`),
  ]);
  return <MenuDetail key={id} hanbi={hanbi} initial={initial} />;
}
