'use client';

import { redirect } from 'next/navigation';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { authErrorMessage } from '../lib/auth-api';
import { useAuthSession, useCurrentUser } from '../lib/auth-queries';

export function AccountSettings() {
  const { pair, ready } = useAuthSession();
  const { data: user, isLoading, error, refetch } = useCurrentUser();

  if (ready && !pair) redirect('/login');

  if (isLoading || !user) return <VStack gap={3} padding={6}>
    {error && <Banner status="error" title={authErrorMessage(error)} />}
    <Text>{error ? '계정 정보를 불러오지 못했습니다.' : '계정 정보를 불러오는 중입니다.'}</Text>
    {error && <Button label="다시 시도" onClick={() => void refetch()} />}
  </VStack>;

  return <VStack gap={6} padding={6}>
    <VStack gap={2}>
      <Heading level={1}>계정 설정</Heading>
      <Text color="secondary">{user.email}</Text>
      <Text>{user.nickname}</Text>
    </VStack>
  </VStack>;
}
