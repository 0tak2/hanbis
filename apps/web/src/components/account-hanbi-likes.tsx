'use client';

import { useCallback } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { authErrorMessage } from '../lib/auth-api';
import { useHanbiLikeActions, useHanbiLikesList } from '../lib/hanbi-likes-queries';
import { HanbiMenuCard } from './hanbi-menu-card';
import { HanbiLikeButton } from './hanbi-like-button';
import { HanbiMenuGridSkeleton } from './hanbi-menu-grid-skeleton';
import { layout } from '../design-system/tokens';

export function AccountHanbiLikes() {
  const likes = useHanbiLikesList();
  const actions = useHanbiLikeActions();
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = likes;
  const nextPageRef = useCallback((node: HTMLElement | null) => {
    if (!node || !hasNextPage || isFetching || isFetchNextPageError || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void fetchNextPage({ cancelRefetch: false });
    }, { rootMargin: '200px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);

  const items = [...new Map(likes.data?.pages.flatMap((page) => page.items).map((item) => [item.id, item] as const) ?? []).values()];
  return <VStack as="section" gap={4}>
    <Heading level={2}>즐겨찾는 매장</Heading>
    {actions.error && <Banner status="error" title={authErrorMessage(actions.error)} />}
    {likes.isPending && <HanbiMenuGridSkeleton count={3} label="즐겨찾기를 불러오는 중입니다." />}
    {likes.isError && !isFetchNextPageError && <VStack gap={2}>
      <Banner status="error" title="즐겨찾기를 불러오지 못했습니다." />
      <Button label="다시 시도" onClick={() => void likes.refetch()} />
    </VStack>}
    {likes.isSuccess && !items.length && <Text color="secondary">즐겨찾는 매장이 아직 없어요. 식단 카드의 별표를 눌러 등록해 보세요.</Text>}
    {!!items.length && <Grid columns={{ minWidth: layout.storeCardMinWidth, max: layout.storeColumns }} gap={4} align="start">
      {items.map((hanbi) => <HanbiMenuCard key={hanbi.id} hanbi={hanbi} headingLevel={3}
        action={<HanbiLikeButton name={hanbi.name} isLiked pending={actions.pendingIds.includes(hanbi.id)}
          onToggle={() => actions.toggle(hanbi.id, true)} />} />)}
    </Grid>}
    {likes.isFetchingNextPage && <HanbiMenuGridSkeleton count={3} label="다음 즐겨찾기를 불러오는 중입니다." />}
    {hasNextPage && <VStack ref={nextPageRef} gap={2} hAlign="center">
      {isFetchNextPageError && <Text>다음 즐겨찾기를 불러오지 못했어요.</Text>}
      <Button label={isFetchNextPageError ? '다음 즐겨찾기 다시 시도' : '즐겨찾기 더 보기'}
        isLoading={likes.isFetchingNextPage} isDisabled={isFetching && !likes.isFetchingNextPage}
        onClick={() => void fetchNextPage({ cancelRefetch: false })} />
    </VStack>}
  </VStack>;
}
