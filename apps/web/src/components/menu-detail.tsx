'use client';

import { useState } from 'react';
import type { HanbiDto } from '../dto/hanbi';
import type { MenuPageDto } from '../dto/menu';
import { MenuEntry } from './menu-entry';
import { Button } from '@astryxdesign/core/Button';
import { Divider } from '@astryxdesign/core/Divider';
import { Heading } from '@astryxdesign/core/Heading';
import { Layout, LayoutContent, LayoutHeader } from '@astryxdesign/core/Layout';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Brand, HanbiProfile } from './shared';

// Astryx detail-page frame with a single content column; the MVP has no editing rail.
export function MenuDetail({ hanbi, initial }: { hanbi: HanbiDto; initial: MenuPageDto }) {
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true); setError(false);
    try {
      const response = await fetch(`/api/hanbis/${hanbi.id}/menus?cursor=${encodeURIComponent(cursor)}`);
      if (!response.ok) throw new Error('식단 조회 실패');
      const page: MenuPageDto = await response.json();
      setItems((current) => [...current, ...page.items.filter((item) => !current.some((previous) => previous.id === item.id))]);
      setCursor(page.nextCursor);
    } catch { setError(true); }
    finally { setLoading(false); }
  }
  return <Layout height="auto" contentWidth={960}
    header={<LayoutHeader hasDivider padding={4}><Brand /></LayoutHeader>}
    content={<LayoutContent role="main" padding={6}>
      <VStack gap={6}>
        <VStack gap={3}>
          <Link href="/">오늘의 한뷔</Link>
          <Heading level={1}>{hanbi.name}</Heading>
          <Text color="secondary">매장에서 올린 식단을 날짜별로 모았어요.</Text>
          <HanbiProfile hanbi={hanbi} />
        </VStack>
        {!items.length && <Text color="secondary">아직 모아둔 식단이 없어요.</Text>}
        {items.map((menu, index) => <VStack key={menu.id} gap={6}>
          {index > 0 && <Divider />}
          <MenuEntry menu={menu} name={hanbi.name} />
        </VStack>)}
        <VStack gap={3} hAlign="center">
          {error && <Text>이전 식단을 불러오지 못했어요. 다시 시도해 주세요.</Text>}
          {cursor && <Button label="이전 식단 더 보기" onClick={loadMore} isLoading={loading} />}
          {!!items.length && !cursor && <Text color="secondary">모아둔 식단을 모두 확인했어요.</Text>}
        </VStack>
      </VStack>
    </LayoutContent>}
  />;
}
