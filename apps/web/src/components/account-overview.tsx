'use client';

import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Divider } from '@astryxdesign/core/Divider';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { authErrorMessage } from '../lib/auth-api';
import { useAuthSession, useCurrentUser } from '../lib/auth-queries';
import { AccountSkeleton } from './loading-skeletons';

export function AccountLoading({ error, refetch, settings, formFields }: { error: unknown; refetch: () => unknown; settings?: boolean; formFields?: number }) {
  if (!error) return <AccountSkeleton settings={settings} formFields={formFields} />;
  return <VStack gap={3} padding={6}>
    <Banner status="error" title={authErrorMessage(error)} />
    <Text>계정 정보를 불러오지 못했습니다.</Text>
    <Button label="다시 시도" onClick={() => void refetch()} />
  </VStack>;
}

export function AccountOverview({ settings = false, children }: { settings?: boolean; children?: ReactNode }) {
  const { pair, ready } = useAuthSession();
  const { data: user, isLoading, error, refetch } = useCurrentUser();
  if (ready && !pair) redirect('/login');
  if (isLoading || !user || !pair) return <AccountLoading error={error} refetch={refetch} settings={settings} />;

  return <VStack gap={6} padding={6}>
    <VStack gap={2}>
      {settings && <Link href="/account">내 계정으로 돌아가기</Link>}
      <Heading level={1}>{settings ? '계정 관리' : '내 계정'}</Heading>
      <Text weight="medium">{user.nickname}</Text>
      <Text color="secondary">{user.email}</Text>
    </VStack>
    {settings ? <VStack gap={4}>
      <Link href="/account/settings/nickname">닉네임 변경</Link>
      <Divider />
      <Link href="/account/settings/password">비밀번호 변경</Link>
      <Divider />
      <Link href="/account/settings/withdraw">계정 탈퇴</Link>
    </VStack> : <>
      <Link href="/account/settings">계정 관리</Link>
      {children}
    </>}
  </VStack>;
}
