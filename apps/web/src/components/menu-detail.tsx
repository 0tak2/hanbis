'use client';

import { useState } from 'react';
import type { Hanbi, MenuPage } from '@hanbis/contracts';
import { Button } from '@astryxdesign/core/Button';
import { Divider } from '@astryxdesign/core/Divider';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Layout, LayoutContent, LayoutHeader } from '@astryxdesign/core/Layout';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Brand, formatDate, MenuNotice, OcrText } from './shared';

// Astryx detail-page frame with a single content column; the MVP has no editing rail.
export function MenuDetail({ hanbi, initial }: { hanbi: Hanbi; initial: MenuPage }) {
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
      const page: MenuPage = await response.json();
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
          {items.length > 0 && <MenuNotice />}
        </VStack>
        {!items.length && <Text color="secondary">아직 모아둔 식단이 없어요.</Text>}
        {items.map((menu, index) => <VStack key={menu.id} gap={6}>
          {index > 0 && <Divider />}
            <VStack as="article" gap={4}>
              <HStack gap={3} hAlign="between" wrap="wrap">
                <Heading level={2}>{menu.mealDate ? formatDate(menu.mealDate)
                  : menu.mealDateStatus === 'PENDING' ? '식단 날짜 확인 중'
                    : menu.mealDateStatus === 'CONFLICT' ? '식단 날짜 확인 필요' : '식단 날짜 미확인'}</Heading>
                <Link href={menu.sourceUrl} target="_blank" rel="noopener noreferrer">원문 보기</Link>
              </HStack>
              {menu.mealDateBasis === 'SOURCE_METADATA' && <Text color="secondary">게시일 기준</Text>}
              {menu.mealDateBasis === 'SCRAPED_AT' && <Text color="secondary">수집일 기준</Text>}
              <Text color="secondary">{menu.publishedAt ? '게시' : '수집'} {new Intl.DateTimeFormat('ko-KR', {
                timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
              }).format(new Date(menu.publishedAt ?? menu.scrapedAt))}</Text>
              {menu.caption && <Text as="p">{menu.caption}</Text>}
              {menu.images.map((image, imageIndex) => <Grid key={image.id} columns={{ minWidth: 300, max: 2 }} gap={4}>
                <a href={image.url} target="_blank" rel="noopener noreferrer" aria-label={`식단 이미지 ${imageIndex + 1} 원본 열기`}>
                  <img src={image.url} alt={`${hanbi.name} ${menu.mealDate ?? '날짜 미확인'} 식단 ${imageIndex + 1}`} loading="lazy"
                    style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 'var(--radius-inner)' }} />
                </a>
                <VStack gap={3}>
                  <Text weight="semibold">식단 텍스트 · {imageIndex + 1}</Text>
                  <OcrText image={image} />
                </VStack>
              </Grid>)}
            </VStack>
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
