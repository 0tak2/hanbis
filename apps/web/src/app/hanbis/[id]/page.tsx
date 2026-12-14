import type { Metadata } from 'next';
import type { HanbiDto } from '../../../dto/hanbi';
import type { MenuPageDto } from '../../../dto/menu';
import { validateId } from '../../../lib/validation';
import { pageMetadata } from '../../../lib/metadata';
import { MenuDetail } from '../../../components/menu-detail';
import { api } from '../../../lib/api';

export default async function HanbiPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  validateId(id);
  const [hanbi, initial] = await Promise.all([
    api<HanbiDto>(`/api/v1/hanbis/${id}`), api<MenuPageDto>(`/api/v1/hanbis/${id}/menus`),
  ]);
  return <MenuDetail key={id} hanbi={hanbi} initial={initial} />;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  validateId(id);
  const hanbi = await api<HanbiDto>(`/api/v1/hanbis/${id}`);
  return pageMetadata(hanbi.name, `${hanbi.name}의 날짜별 식단과 이용 정보`, `/hanbis/${id}`);
}
