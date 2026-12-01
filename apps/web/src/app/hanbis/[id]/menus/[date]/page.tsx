import type { Metadata } from 'next';
import { Heading } from '@astryxdesign/core/Heading';
import { Layout, LayoutContent, LayoutHeader } from '@astryxdesign/core/Layout';
import { Link } from '@astryxdesign/core/Link';
import { VStack } from '@astryxdesign/core/VStack';
import { Brand, HanbiProfile } from '../../../../../components/shared';
import { formatDate } from '../../../../../lib/date';
import { MenuEntry } from '../../../../../components/menu-entry';
import type { HanbiDto } from '../../../../../dto/hanbi';
import type { DailyMenuDto, MenuOgDto } from '../../../../../dto/menu';
import { api } from '../../../../../lib/api';
import { pageMetadata } from '../../../../../lib/metadata';
import { validateDate, validateId } from '../../../../../lib/validation';

type Props = { params: Promise<{ id: string; date: string }> };

async function load(params: Props['params']) {
  const { id, date } = await params;
  validateId(id); validateDate(date);
  const [hanbi, menu] = await Promise.all([
    api<HanbiDto>(`/api/hanbis/${id}`), api<DailyMenuDto>(`/api/hanbis/${id}/menus?date=${date}`),
  ]);
  return { id, date, hanbi, menu };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, date, hanbi, menu } = await load(params);
  let imageUrl: string | null = null;
  try { imageUrl = (await api<MenuOgDto>(`/api/hanbis/${id}/menus/og?date=${date}`)).imageUrl; }
  catch { /* Keep the menu available when image generation or its network request fails. */ }
  return pageMetadata(`${hanbi.name} · ${formatDate(date)} 식단`, menu.items.join(' · '),
    `/hanbis/${id}/menus/${date}`, imageUrl);
}

export default async function DailyMenuPage({ params }: Props) {
  const { id, hanbi, menu } = await load(params);
  return <Layout height="auto" contentWidth={960}
    header={<LayoutHeader hasDivider padding={4}><Brand /></LayoutHeader>}
    content={<LayoutContent role="main" padding={6}>
      <VStack gap={6}>
        <Link href={`/hanbis/${id}`}>{hanbi.name} 식단 이력</Link>
        <Heading level={1}>{hanbi.name}</Heading>
        <HanbiProfile hanbi={hanbi} />
        <MenuEntry menu={menu} name={hanbi.name} isDetail />
      </VStack>
    </LayoutContent>}
  />;
}
