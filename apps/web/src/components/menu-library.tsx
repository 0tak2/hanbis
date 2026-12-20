'use client';

import type { TodayResponseDto } from '../dto/hanbi';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { useRouter } from 'next/navigation';
import { SiteLayout } from './site-layout';
import { layout } from '../design-system/tokens';
import { formatDate } from '../lib/date';
import { HanbiMenuCard } from './hanbi-menu-card';
import { HanbiLikeButton } from './hanbi-like-button';
import { HanbiMenuGridSkeleton } from './hanbi-menu-grid-skeleton';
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

  return <SiteLayout>
    <VStack gap={8}>
      <HStack hAlign="between" vAlign="end" wrap="wrap" gap={3}>
        <VStack gap={2}>
          <Text color="accent" weight="bold">{formatDate(today.date)}</Text>
          <Heading level={1} type="display-1" weight="bold">오늘의 식단</Heading>
        </VStack>
        {!pair && <Text color="secondary" type="supporting">{today.hanbis.length}개 매장</Text>}
      </HStack>
      {actions.error && <Banner status="error" title={authErrorMessage(actions.error)} />}
      {pair && <VStack as="section" aria-label="즐겨찾는 매장" gap={4}>
        <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
          <Heading level={2}>즐겨찾는 매장</Heading>
          <Link href="/account">더보기</Link>
        </HStack>
        {recent.isPending && <HanbiMenuGridSkeleton count={4} label="즐겨찾기를 불러오는 중입니다." />}
        {recent.isError && <VStack gap={2}>
          <Banner status="error" title="즐겨찾기를 불러오지 못했습니다." />
          <Button label="즐겨찾기 다시 시도" onClick={() => void recent.refetch()} />
        </VStack>}
        {recent.isSuccess && !recent.data.items.length && <Text color="secondary">즐겨찾는 매장이 아직 없어요. 식단 카드의 별표를 눌러 등록해 보세요.</Text>}
        {!!recent.data?.items.length && <Grid columns={{ minWidth: layout.storeCardMinWidth, max: layout.storeColumns }} gap={4} align="start">
          {recent.data.items.map((hanbi) => <HanbiMenuCard key={hanbi.id} hanbi={hanbi} headingLevel={3}
            action={<HanbiLikeButton name={hanbi.name} isLiked pending={actions.pendingIds.includes(hanbi.id)}
              onToggle={() => toggle(hanbi.id, true)} />} />)}
        </Grid>}
      </VStack>}
      <VStack as="section" aria-label="전체 매장 식단" gap={4}>
        {pair && <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
          <Heading level={2}>전체 매장 식단</Heading>
          <Text color="secondary" type="supporting">{today.hanbis.length}개 매장</Text>
        </HStack>}
        {pair && personalized.isError && <VStack gap={2}>
          <Banner status="error" title="매장 즐겨찾기 상태를 불러오지 못했습니다." />
          <Button label="즐겨찾기 상태 다시 시도" onClick={() => void personalized.refetch()} />
        </VStack>}
        {pair && personalized.isPending ? <HanbiMenuGridSkeleton label="매장 즐겨찾기 상태를 불러오는 중입니다." /> : today.hanbis.length ? <Grid columns={{ minWidth: layout.storeCardMinWidth, max: layout.storeColumns }} gap={4} align="start">
          {today.hanbis.map((hanbi) => {
            const isLiked = Boolean(pair && personalized.data && hanbi.isLiked);
            return <HanbiMenuCard key={hanbi.id} hanbi={hanbi} headingLevel={pair ? 3 : 2}
              action={<HanbiLikeButton name={hanbi.name} isLiked={isLiked} pending={actions.pendingIds.includes(hanbi.id)}
                disabled={!ready || Boolean(pair && !personalized.data)} onToggle={() => toggle(hanbi.id, isLiked)} />} />;
          })}
        </Grid> : <Text color="secondary">아직 등록된 매장이 없어요.</Text>}
      </VStack>
      {ready && !pair && <Text type="supporting" color="secondary">로그인하면 즐겨찾기를 이용할 수 있어요.</Text>}
    </VStack>
  </SiteLayout>;
}
