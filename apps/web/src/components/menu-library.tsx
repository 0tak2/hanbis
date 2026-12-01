'use client';

import type { TodayResponseDto } from '../dto/hanbi';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { Layout, LayoutContent, LayoutHeader } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Brand } from './shared';
import { formatDate } from '../lib/date';

// Astryx library template frame: aligned regions, gap 6, responsive card grid.
export function MenuLibrary({ data }: { data: TodayResponseDto }) {
  return <Layout height="auto" contentWidth={960}
    header={<LayoutHeader hasDivider padding={6}><Brand /></LayoutHeader>}
    content={<LayoutContent role="main" padding={6}>
      <VStack gap={6}>
        <VStack gap={2}>
          <Text color="secondary">{formatDate(data.date)}</Text>
          <Heading level={1}>오늘, 한뷔 어때요?</Heading>
          <Text color="secondary">한식 뷔페의 오늘 식단을 한눈에 확인하세요.</Text>
        </VStack>
        {data.hanbis.length ? <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
          {data.hanbis.map((hanbi) => {
            const menu = hanbi.menu;
            return <ClickableCard key={hanbi.id} href={`/hanbis/${hanbi.id}`} label={`${hanbi.name} 식단 이력 보기`} padding={4}>
              <VStack gap={4}>
                <Heading level={2}>{hanbi.name}</Heading>
                {hanbi.address && <Text color="secondary">{hanbi.address}</Text>}
                {menu ? <VStack gap={2}>
                  {menu.items.slice(0, 6).map((item, index) => <Text key={`${index}-${item}`}>{item}</Text>)}
                  {menu.items.length > 6 && <Text color="secondary">외 {menu.items.length - 6}가지</Text>}
                  {menu.photoUrls[0] && <img src={menu.photoUrls[0]} alt={`${hanbi.name} ${data.date} 음식 사진`} loading="lazy"
                    style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 'var(--radius-inner)' }} />}
                </VStack> : <VStack gap={2} paddingBlock={10}>
                  <Text weight="medium">오늘 식단 미등록</Text>
                  <Text color="secondary">이전 식단은 한뷔를 눌러 확인할 수 있어요.</Text>
                </VStack>}
                <Text weight="medium">날짜별 식단 보기</Text>
              </VStack>
            </ClickableCard>;
          })}
        </Grid> : <Text color="secondary">아직 등록된 한뷔가 없어요.</Text>}
      </VStack>
    </LayoutContent>}
  />;
}
