'use client';

import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import type { UserProfile } from '@hanbis/contracts/user';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Divider } from '@astryxdesign/core/Divider';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { authApi } from '../lib/auth-api';
import { clearTokenFamily, getAuthSessionSnapshot, getTokenFamily, isSameTokenFamily, readLatestTokenPair, subscribeAuthSession, type TokenFamily } from '../lib/auth-session';
import { queryKeys } from '../lib/query-keys';
import { useAuthSession, useCurrentUser } from '../lib/auth-queries';
import { validateNicknameLength, validatePasswordLength } from '../lib/auth-form-validation';

type ProfileFields = { nickname: string };
type PasswordFields = { currentPassword: string; newPassword: string; confirmPassword: string };
type WithdrawFields = { currentPassword: string; confirm: boolean };
type TerminalCompletion = { kind: 'password' | 'withdraw'; family: TokenFamily };

export function AccountSettings() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { pair, ready } = useAuthSession();
  const { data: user, isLoading, error, refetch } = useCurrentUser();
  const [message, setMessage] = useState<string | null>(null);
  const [terminalCompletion, setTerminalCompletion] = useState<TerminalCompletion | null>(null);
  const [terminalActionPending, setTerminalActionPending] = useState(false);
  const terminalActionPendingRef = useRef(false);
  const passwordChanged = terminalCompletion?.kind === 'password' && !pair;
  const withdrawn = terminalCompletion?.kind === 'withdraw' && !pair;
  const profileForm = useForm<ProfileFields>({ defaultValues: { nickname: '' } });
  const passwordForm = useForm<PasswordFields>({ defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' } });
  const withdrawForm = useForm<WithdrawFields>({ defaultValues: { currentPassword: '', confirm: false } });
  const withdrawalConfirmed = useWatch({ control: withdrawForm.control, name: 'confirm' });

  useEffect(() => {
    if (user) profileForm.reset({ nickname: user.nickname });
  }, [user, profileForm]);

  useEffect(() => {
    const clearStaleCompletion = () => {
      if (!terminalCompletion) return;
      const family = getTokenFamily(getAuthSessionSnapshot());
      if (family && (family.userId !== terminalCompletion.family.userId || family.sessionId !== terminalCompletion.family.sessionId)) {
        setTerminalCompletion(null);
      }
    };
    const unsubscribe = subscribeAuthSession(clearStaleCompletion);
    queueMicrotask(clearStaleCompletion);
    return () => { unsubscribe(); };
  }, [terminalCompletion]);

  useEffect(() => {
    if (ready && !pair && !passwordChanged && !withdrawn
      && !terminalActionPending && !terminalActionPendingRef.current) router.replace('/login');
  }, [router, ready, pair, passwordChanged, withdrawn, terminalActionPending]);

  const updateProfile = useMutation({
    mutationFn: ({ nickname, expectedPair }: { nickname: string; expectedPair: NonNullable<typeof pair> }) => authApi.updateNickname({ nickname }, expectedPair),
    onSuccess: (profile: UserProfile, variables) => {
      if (!isSameTokenFamily(variables.expectedPair, readLatestTokenPair())) return;
      const family = getTokenFamily(variables.expectedPair);
      if (!family) return;
      queryClient.setQueryData(queryKeys.private.me(profile.id, family.sessionId), profile);
      setMessage('닉네임을 변경했습니다.');
    },
    onError: (reason, variables) => { if (isSameTokenFamily(variables.expectedPair, readLatestTokenPair())) setMessage(errorMessage(reason)); },
  });
  const changePassword = useMutation({
    mutationFn: ({ currentPassword, newPassword, expectedPair }: { currentPassword: string; newPassword: string; expectedPair: NonNullable<typeof pair> }) => authApi.changePassword({ currentPassword, newPassword }, expectedPair),
    onSuccess: (_data, variables) => completeTerminalAction('password', variables.expectedPair),
    onError: (reason, variables) => { if (isSameTokenFamily(variables.expectedPair, readLatestTokenPair())) setMessage(errorMessage(reason)); },
  });
  const withdraw = useMutation({
    mutationFn: ({ currentPassword, expectedPair }: { currentPassword: string; expectedPair: NonNullable<typeof pair> }) => authApi.withdraw({ currentPassword }, expectedPair),
    onSuccess: (_data, variables) => completeTerminalAction('withdraw', variables.expectedPair),
    onError: (reason, variables) => { if (isSameTokenFamily(variables.expectedPair, readLatestTokenPair())) setMessage(errorMessage(reason)); },
  });

  async function completeTerminalAction(kind: TerminalCompletion['kind'], expectedPair: NonNullable<typeof pair>) {
    const family = getTokenFamily(expectedPair);
    if (!family || !isSameTokenFamily(expectedPair, readLatestTokenPair())) return;
    terminalActionPendingRef.current = true;
    setTerminalActionPending(true);
    try {
      const cleared = await clearPrivateSession(expectedPair);
      if (!cleared || readLatestTokenPair()) return;
      setTerminalCompletion({ kind, family });
    } finally {
      terminalActionPendingRef.current = false;
      setTerminalActionPending(false);
    }
  }

  async function clearPrivateSession(expectedPair: NonNullable<typeof pair>) {
    const family = getTokenFamily(expectedPair);
    if (!family) return false;
    const cleared = await clearTokenFamily(expectedPair);
    if (!cleared) return false;
    const key = queryKeys.private.user(family.userId, family.sessionId);
    void queryClient.cancelQueries({ queryKey: key });
    queryClient.removeQueries({ queryKey: key });
    return true;
  }

  if (passwordChanged) return <VStack gap={3} padding={6}>
    <Heading level={2}>비밀번호를 변경했습니다</Heading>
    <Text>새 비밀번호로 다시 로그인해 주세요.</Text>
    <Button label="로그인으로 이동" onClick={() => router.replace('/login')} />
  </VStack>;

  if (withdrawn) return <VStack gap={3} padding={6}>
    <Heading level={2}>계정 탈퇴를 완료했습니다</Heading>
    <Text>계정은 영구 삭제 전까지 이메일 인증으로 복구할 수 있습니다.</Text>
    <Button label="계정 복구" onClick={() => router.replace('/recovery')} />
  </VStack>;

  if (isLoading || !user) return <VStack gap={3} padding={6}>
    {error && <Banner status="error" title={errorMessage(error)} />}
    <Text>{error ? '계정 정보를 불러오지 못했습니다.' : '계정 정보를 불러오고 있어요.'}</Text>
    {error && <Button label="다시 시도" onClick={() => void refetch()} />}
  </VStack>;

  return <VStack gap={6} padding={6}>
    <VStack gap={2}>
      <Heading level={1}>계정 설정</Heading>
      <Text color="secondary">{user.email}</Text>
    </VStack>
    {message && <Banner status={updateProfile.isError || changePassword.isError || withdraw.isError ? 'error' : 'success'} title={message} />}
    <form noValidate onSubmit={profileForm.handleSubmit(({ nickname }) => { if (!pair) return; setMessage(null); updateProfile.mutate({ nickname, expectedPair: pair }); })}>
      <VStack gap={3}>
        <Heading level={2}>닉네임</Heading>
        <Controller control={profileForm.control} name="nickname" rules={{ required: '닉네임을 입력해 주세요.', validate: validateNicknameLength }} render={({ field, fieldState }) => <TextInput
          label="닉네임" autoComplete="nickname" htmlName="nickname" isRequired width="100%" value={field.value} onChange={(value) => field.onChange(value)}
          status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
        />} />
        <Button label="닉네임 저장" type="submit" variant="primary" isLoading={updateProfile.isPending} />
      </VStack>
    </form>
    <Divider />
    <form noValidate onSubmit={passwordForm.handleSubmit(({ currentPassword, newPassword }) => { if (!pair) return; setMessage(null); changePassword.mutate({ currentPassword, newPassword, expectedPair: pair }); })}>
      <VStack gap={3}>
        <Heading level={2}>비밀번호 변경</Heading>
        <PasswordField control={passwordForm.control} name="currentPassword" label="현재 비밀번호" autocomplete="current-password" />
        <PasswordField control={passwordForm.control} name="newPassword" label="새 비밀번호" autocomplete="new-password" validate={validatePasswordLength} />
        <PasswordField control={passwordForm.control} name="confirmPassword" label="새 비밀번호 확인" autocomplete="new-password" validate={(value) => value === passwordForm.getValues('newPassword') || '비밀번호가 일치하지 않습니다.'} />
        <Text color="secondary">비밀번호는 15~128자로 입력해 주세요. 변경 후 다시 로그인해야 합니다.</Text>
        <Button label="비밀번호 변경" type="submit" variant="primary" isLoading={changePassword.isPending} />
      </VStack>
    </form>
    <Divider />
    <form noValidate onSubmit={withdrawForm.handleSubmit(({ currentPassword }) => { if (!pair) return; setMessage(null); withdraw.mutate({ currentPassword, expectedPair: pair }); })}>
      <VStack gap={3}>
        <Heading level={2}>계정 탈퇴</Heading>
        <Text>탈퇴한 계정은 로그인할 수 없습니다. 영구 삭제 전까지 이메일 인증으로 복구할 수 있습니다.</Text>
        <PasswordField control={withdrawForm.control} name="currentPassword" label="현재 비밀번호 확인" autocomplete="current-password" />
        <Controller control={withdrawForm.control} name="confirm" rules={{ validate: (value) => value || '탈퇴 확인을 선택해 주세요.' }} render={({ field, fieldState }) => <VStack gap={1}>
          <CheckboxInput label="계정 탈퇴를 확인했습니다" value={field.value} onChange={field.onChange} />
          {fieldState.error && <Text>{fieldState.error.message}</Text>}
        </VStack>} />
        <Button label="계정 탈퇴" type="submit" variant="destructive" isDisabled={!withdrawalConfirmed} isLoading={withdraw.isPending} />
      </VStack>
    </form>
  </VStack>;
}

function PasswordField<T extends FieldValues>({ control, name, label, autocomplete, validate }: {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  autocomplete: string;
  validate?: (value: string) => true | string;
}) {
  return <Controller control={control} name={name} rules={{ required: '입력해 주세요.', validate }} render={({ field, fieldState }) => <TextInput
    label={label} type="password" autoComplete={autocomplete} htmlName={name} isRequired width="100%" value={field.value} onChange={(value) => field.onChange(value)}
    status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
  />} />;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}
