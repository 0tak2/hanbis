'use client';

import type { TodayResponseDto } from '../dto/hanbi';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { Layout, LayoutContent, LayoutHeader } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Brand } from './shared';
import { formatDate } from '../lib/date';
import { HanbiMenuCard } from './hanbi-menu-card';

export function MenuLibrary({ data }: { data: TodayResponseDto }) {
  return <Layout height="auto" contentWidth={960}
    header={<LayoutHeader hasDivider padding={6}><Brand /></LayoutHeader>}
    content={<LayoutContent role="main" padding={6}>
      <VStack gap={6}>
        <VStack gap={2}>
          <Text color="secondary">{formatDate(data.date)}</Text>
          <Heading level={1}>오늘의 식단</Heading>
          <Text color="secondary">한식 뷔페 매장의 오늘 식단을 한눈에 확인하세요.</Text>
        </VStack>
        {data.hanbis.length ? <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
          {data.hanbis.map((hanbi) => <HanbiMenuCard key={hanbi.id} hanbi={hanbi} />)}
        </Grid> : <Text color="secondary">아직 등록된 매장이 없어요.</Text>}
      </VStack>
    </LayoutContent>}
  />;
}
