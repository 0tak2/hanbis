'use client';

import type { HanbiDto } from '../dto/hanbi';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { authApi } from '../lib/auth-api';
import { clearTokenFamily, getTokenFamily, readLatestTokenPair } from '../lib/auth-session';
import { queryKeys } from '../lib/query-keys';
import { useAuthSession } from '../lib/auth-queries';

export function Brand() {
  return <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
    <Link href="/" weight="bold" size="xl" color="primary">hanbis</Link>
    <HStack gap={4} vAlign="center" wrap="wrap">
      <Text color="secondary">직장인의 든든한 점심</Text>
      <AuthActions />
    </HStack>
  </HStack>;
}

function AuthActions() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { pair } = useAuthSession();
  const logout = useMutation({
    mutationFn: async (expectedPair: NonNullable<typeof pair>) => {
      const family = getTokenFamily(expectedPair);
      if (!family) return false;
      const key = queryKeys.private.user(family.userId, family.sessionId);
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.removeQueries({ queryKey: key });
      const cleared = await clearTokenFamily(expectedPair);
      void authApi.logoutCaptured(expectedPair.accessToken);
      return cleared;
    },
    onSuccess: () => {
      if (!readLatestTokenPair()) router.push('/');
    },
  });
  return pair ? <HStack gap={3} vAlign="center" wrap="wrap">
    <Link href="/account">내 계정</Link>
    <Button label="로그아웃" size="sm" isLoading={logout.isPending} onClick={() => pair && logout.mutate(pair)} />
  </HStack> : <HStack gap={3} vAlign="center">
    <Link href="/login">로그인</Link>
    <Link href="/signup">회원가입</Link>
  </HStack>;
}

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

export function HanbiProfile({ hanbi }: { hanbi: HanbiDto }) {
  return <VStack gap={2}>
    {hanbi.isClosed && <Text weight="bold">폐업한 매장입니다. 이전 식단 이력을 보관하고 있어요.</Text>}
    {hanbi.address && <Text>{hanbi.address}</Text>}
    {hanbi.businessDays !== null && <Text color="secondary">정기 영업일: {hanbi.businessDays.length
      ? hanbi.businessDays.map((day) => weekdays[day]).join(' · ') : '없음'}</Text>}
    {hanbi.businessHours && <Text color="secondary">{hanbi.businessHours}</Text>}
    {hanbi.latitude !== null && hanbi.longitude !== null && <Link
      href={`https://www.google.com/maps/search/?api=1&query=${hanbi.latitude},${hanbi.longitude}`}
      target="_blank" rel="noopener noreferrer">지도 보기</Link>}
  </VStack>;
}
