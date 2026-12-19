'use client';

import type { TodayResponseDto } from '../dto/hanbi';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Layout, LayoutContent, LayoutHeader } from '@astryxdesign/core/Layout';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { useRouter } from 'next/navigation';
import { Brand } from './shared';
import { formatDate } from '../lib/date';
import { HanbiMenuCard } from './hanbi-menu-card';
import { HanbiLikeButton } from './hanbi-like-button';
import { authErrorMessage } from '../lib/auth-api';
import { useAuthSession } from '../lib/auth-queries';
import { useHanbiLikeActions, usePersonalizedTodayMenus, useRecentHanbiLikes } from '../lib/hanbi-likes-queries';

export function MenuLibrary({ data }: { data: TodayResponseDto }) {
  const router = useRouter();
  const { pair, ready } = useAuthSession();
  const recent = useRecentHanbiLikes();
  const personalized = usePersonalizedTodayMenus(data.date);
  const actions = useHanbiLikeActions();
  const today = personalized.data ?? data;

  function toggle(hanbiId: string, isLiked: boolean) {
    if (!pair) {
      router.push('/login');
      return;
    }
    actions.toggle(hanbiId, isLiked);
  }

  return <Layout height="auto" contentWidth={960}
    header={<LayoutHeader hasDivider padding={6}><Brand /></LayoutHeader>}
    content={<LayoutContent role="main" padding={6}>
      <VStack gap={6}>
        <VStack gap={2}>
          <Text color="secondary">{formatDate(today.date)}</Text>
          <Heading level={1}>오늘의 식단</Heading>
          <Text color="secondary">한식 뷔페 매장의 오늘 식단을 한눈에 확인하세요.</Text>
        </VStack>
        {actions.error && <Banner status="error" title={authErrorMessage(actions.error)} />}
        <VStack as="section" aria-label="즐겨찾는 한식뷔페" gap={4}>
          <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
            <Heading level={2}>즐겨찾는 한식뷔페</Heading>
            {pair && <Link href="/account">더보기</Link>}
          </HStack>
          {!ready ? <Text color="secondary">즐겨찾기를 불러오는 중입니다.</Text>
            : !pair ? <Text color="secondary">로그인하면 즐겨찾기를 이용할 수 있어요.</Text>
              : <>
                {recent.isPending && <Text color="secondary">즐겨찾기를 불러오는 중입니다.</Text>}
                {recent.isError && <VStack gap={2}>
                  <Banner status="error" title="즐겨찾기를 불러오지 못했습니다." />
                  <Button label="즐겨찾기 다시 시도" onClick={() => void recent.refetch()} />
                </VStack>}
                {recent.isSuccess && !recent.data.items.length && <Text color="secondary">즐겨찾는 매장이 아직 없어요. 식단 카드의 별표를 눌러 등록해 보세요.</Text>}
                {!!recent.data?.items.length && <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
                  {recent.data.items.map((hanbi) => <HanbiMenuCard key={hanbi.id} hanbi={hanbi} headingLevel={3}
                    action={<HanbiLikeButton name={hanbi.name} isLiked pending={actions.pendingIds.includes(hanbi.id)}
                      onToggle={() => toggle(hanbi.id, true)} />} />)}
                </Grid>}
              </>}
        </VStack>
        <VStack as="section" aria-label="전체 매장 식단" gap={4}>
          <Heading level={2}>전체 매장 식단</Heading>
          {pair && personalized.isError && <VStack gap={2}>
            <Banner status="error" title="매장 즐겨찾기 상태를 불러오지 못했습니다." />
            <Button label="즐겨찾기 상태 다시 시도" onClick={() => void personalized.refetch()} />
          </VStack>}
          {today.hanbis.length ? <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
            {today.hanbis.map((hanbi) => {
              const isLiked = Boolean(pair && personalized.data && hanbi.isLiked);
              return <HanbiMenuCard key={hanbi.id} hanbi={hanbi} headingLevel={3}
                action={<HanbiLikeButton name={hanbi.name} isLiked={isLiked} pending={actions.pendingIds.includes(hanbi.id)}
                  disabled={!ready || Boolean(pair && !personalized.data)} onToggle={() => toggle(hanbi.id, isLiked)} />} />;
            })}
          </Grid> : <Text color="secondary">아직 등록된 매장이 없어요.</Text>}
        </VStack>
      </VStack>
    </LayoutContent>}
  />;
}
