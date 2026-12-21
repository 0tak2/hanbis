'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import type { HanbiDto } from '../dto/hanbi';
import type { MenuPageDto } from '../dto/menu';
import { queryKeys } from '../lib/query-keys';
import { browserApiUrl } from '../lib/browser-api';
import { MenuEntry } from './menu-entry';
import { Button } from '@astryxdesign/core/Button';
import { Divider } from '@astryxdesign/core/Divider';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { HanbiProfile } from './shared';
import { SiteLayout } from './site-layout';
import { MenuEntrySkeleton } from './menu-entry-skeleton';

export function MenuDetail({ hanbi, initial }: { hanbi: HanbiDto; initial: MenuPageDto }) {
  const initialPageSignature = `${initial.items.map(({ id, updatedAt }) => `${id}:${updatedAt}`).join('|')}:${initial.nextCursor ?? ''}`;
  const history = useInfiniteQuery({
    queryKey: queryKeys.menuHistory(hanbi.id, initialPageSignature),
    initialPageParam: null as string | null,
    initialData: { pages: [initial], pageParams: [null] },
    retry: false,
    staleTime: 60_000,
    queryFn: async ({ pageParam, signal }) => {
      const cursor = pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : '';
      const response = await fetch(browserApiUrl(`/api/v1/hanbis/${hanbi.id}/menus${cursor}`), { signal });
      if (!response.ok) throw new Error('식단 조회 실패');
      return response.json() as Promise<MenuPageDto>;
    },
    getNextPageParam: (lastPage, _pages, _lastPageParam, pageParams) => {
      const nextCursor = lastPage.nextCursor;
      return nextCursor && !pageParams.includes(nextCursor) ? nextCursor : undefined;
    },
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const seenItems = new Set<string>();
  const items = [];
  let remainingPhotoCount = 2;
  for (const menu of history.data.pages.flatMap((page) => page.items)) {
    if (seenItems.has(menu.id)) continue;
    seenItems.add(menu.id);
    const photoUrls = menu.photoUrls.slice(0, remainingPhotoCount);
    remainingPhotoCount -= photoUrls.length;
    items.push({ ...menu, photoUrls });
  }
  return <SiteLayout reading>
    <VStack gap={6}>
      <VStack gap={3}>
        <Link href="/">오늘 식단</Link>
        <Heading level={1}>{hanbi.name}</Heading>
        <HanbiProfile hanbi={hanbi} />
      </VStack>
      {!items.length && <Text color="secondary">아직 모아둔 식단이 없어요.</Text>}
      {items.map((menu, index) => <VStack key={menu.id} gap={6}>
        {index > 0 && <Divider />}
        <MenuEntry menu={menu} name={hanbi.name} />
      </VStack>)}
      {history.isFetchingNextPage && <MenuEntrySkeleton />}
      <VStack gap={3} hAlign="center">
        {history.isFetchNextPageError && <Text>이전 식단을 불러오지 못했어요. 다시 시도해 주세요.</Text>}
        {history.hasNextPage && <Button label="이전 식단 더 보기" onClick={() => history.fetchNextPage({ cancelRefetch: false })} isLoading={history.isFetchingNextPage} />}
        {!!items.length && !history.hasNextPage && <Text color="secondary">모아둔 식단을 모두 확인했어요.</Text>}
      </VStack>
    </VStack>
  </SiteLayout>;
}
