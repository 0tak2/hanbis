'use client';

import { useState } from 'react';
import { Controller, useForm, useWatch, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { redirect, useRouter } from 'next/navigation';
import type { UserProfile } from '@hanbis/contracts/user';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { authApi, authErrorMessage } from '../lib/auth-api';
import { clearTokenFamily, getTokenFamily, isSameTokenFamily, readLatestTokenPair } from '../lib/auth-session';
import { queryKeys } from '../lib/query-keys';
import { useAuthSession, useCurrentUser } from '../lib/auth-queries';
import { validateNicknameLength, validatePasswordLength } from '../lib/auth-form-validation';
import { AccountLoading } from './account-overview';
import { AccountSettingsSkeleton } from './account-settings-skeleton';
import { layout } from '../design-system/tokens';

type ProfileFields = { nickname: string };
type PasswordFields = { currentPassword: string; newPassword: string; confirmPassword: string };
type WithdrawFields = { currentPassword: string; confirm: boolean };
type TerminalCompletion = 'password' | 'withdraw';
type AccountSection = 'nickname' | 'password' | 'withdraw';

const sectionTitles: Record<AccountSection, string> = { nickname: '닉네임 변경', password: '비밀번호 변경', withdraw: '계정 탈퇴' };

export function AccountSettings({ section }: { section: AccountSection }) {
  const { pair, ready } = useAuthSession();
  const family = getTokenFamily(pair);
  const familyKey = family ? JSON.stringify([family.userId, family.sessionId]) : null;
  const [lastFamily, setLastFamily] = useState(familyKey);
  if (familyKey && familyKey !== lastFamily) setLastFamily(familyKey);

  return <SessionAccountSettings key={`${familyKey ?? lastFamily}:${section}`} pair={pair} ready={ready} section={section} />;
}

function SessionAccountSettings({ pair, ready, section }: ReturnType<typeof useAuthSession> & { section: AccountSection }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: user, isLoading, error, refetch } = useCurrentUser();
  const [message, setMessage] = useState<string | null>(null);
  const [terminalCompletion, setTerminalCompletion] = useState<TerminalCompletion | null>(null);
  const passwordChanged = terminalCompletion === 'password' && !pair;
  const withdrawn = terminalCompletion === 'withdraw' && !pair;
  const profileForm = useForm<ProfileFields>({
    defaultValues: { nickname: '' },
    values: { nickname: user?.nickname ?? '' },
    resetOptions: { keepDirtyValues: true },
  });
  const passwordForm = useForm<PasswordFields>({ defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' } });
  const withdrawForm = useForm<WithdrawFields>({ defaultValues: { currentPassword: '', confirm: false } });
  const withdrawalConfirmed = useWatch({ control: withdrawForm.control, name: 'confirm' });

  const updateProfile = useMutation({
    mutationFn: ({ nickname, expectedPair }: { nickname: string; expectedPair: NonNullable<typeof pair> }) => authApi.updateNickname({ nickname }, expectedPair),
    onSuccess: (profile: UserProfile, variables) => {
      if (!isSameTokenFamily(variables.expectedPair, readLatestTokenPair())) return;
      const family = getTokenFamily(variables.expectedPair);
      if (!family) return;
      if (profileForm.getValues('nickname') === variables.nickname) profileForm.reset({ nickname: profile.nickname });
      queryClient.setQueryData(queryKeys.private.me(profile.id, family.sessionId), profile);
      setMessage('닉네임을 변경했습니다.');
    },
    onError: (reason, variables) => { if (isSameTokenFamily(variables.expectedPair, readLatestTokenPair())) setMessage(authErrorMessage(reason)); },
  });
  const changePassword = useMutation({
    mutationFn: ({ currentPassword, newPassword, expectedPair }: { currentPassword: string; newPassword: string; expectedPair: NonNullable<typeof pair> }) => authApi.changePassword({ currentPassword, newPassword }, expectedPair),
    onSuccess: (_data, variables) => completeTerminalAction('password', variables.expectedPair),
    onError: (reason, variables) => { if (isSameTokenFamily(variables.expectedPair, readLatestTokenPair())) setMessage(authErrorMessage(reason)); },
  });
  const withdraw = useMutation({
    mutationFn: ({ currentPassword, expectedPair }: { currentPassword: string; expectedPair: NonNullable<typeof pair> }) => authApi.withdraw({ currentPassword }, expectedPair),
    onSuccess: (_data, variables) => completeTerminalAction('withdraw', variables.expectedPair),
    onError: (reason, variables) => { if (isSameTokenFamily(variables.expectedPair, readLatestTokenPair())) setMessage(authErrorMessage(reason)); },
  });

  async function completeTerminalAction(kind: TerminalCompletion, expectedPair: NonNullable<typeof pair>) {
    if (!isSameTokenFamily(expectedPair, readLatestTokenPair())) return;
    const cleared = await clearTokenFamily(expectedPair);
    if (cleared && !readLatestTokenPair()) setTerminalCompletion(kind);
  }

  if (passwordChanged) return <VStack gap={3} padding={6}>
    <Heading level={2}>비밀번호를 변경했습니다</Heading>
    <Text>새 비밀번호로 다시 로그인해 주세요.</Text>
    <Button label="로그인으로 이동" onClick={() => router.replace('/login')} />
  </VStack>;

  if (withdrawn) return <VStack gap={3} padding={6}>
    <Heading level={2}>계정 탈퇴가 완료되었습니다</Heading>
    <Text>계정은 영구 삭제 전까지 이메일 인증으로 복구할 수 있습니다.</Text>
    <Button label="계정 복구" onClick={() => router.replace('/recovery')} />
  </VStack>;

  if (ready && !pair && !changePassword.isPending && !withdraw.isPending) redirect('/login');

  if (isLoading || !user || !pair) return <AccountLoading error={error} refetch={refetch}><AccountSettingsSkeleton formFields={section === 'password' ? 3 : 1} /></AccountLoading>;

  return <VStack width="100%" maxWidth={layout.formWidth} gap={6} padding={4}>
    <VStack gap={2}>
      <Link href="/account/settings">계정 관리로 돌아가기</Link>
      <Heading level={1}>{sectionTitles[section]}</Heading>
      <Text color="secondary">{user.email}</Text>
    </VStack>
    {message && <Banner status={updateProfile.isError || changePassword.isError || withdraw.isError ? 'error' : 'success'} title={message} />}
    {section === 'nickname' && <form noValidate onSubmit={profileForm.handleSubmit(({ nickname }) => { if (!pair) return; setMessage(null); updateProfile.mutate({ nickname, expectedPair: pair }); })}>
      <VStack gap={3}>
        <Controller control={profileForm.control} name="nickname" rules={{ required: '닉네임을 입력해 주세요.', validate: validateNicknameLength }} render={({ field, fieldState }) => <TextInput
          label="닉네임" autoComplete="nickname" htmlName="nickname" isRequired width="100%" value={field.value} onChange={(value) => field.onChange(value)}
          status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
        />} />
        <Button label="닉네임 저장" type="submit" variant="primary" isLoading={updateProfile.isPending} isDisabled={!profileForm.formState.dirtyFields.nickname} />
      </VStack>
    </form>}
    {section === 'password' && <form noValidate onSubmit={passwordForm.handleSubmit(({ currentPassword, newPassword }) => { if (!pair) return; setMessage(null); changePassword.mutate({ currentPassword, newPassword, expectedPair: pair }); })}>
      <VStack gap={3}>
        <PasswordField control={passwordForm.control} name="currentPassword" label="현재 비밀번호" autocomplete="current-password" />
        <PasswordField control={passwordForm.control} name="newPassword" label="새 비밀번호" autocomplete="new-password" validate={validatePasswordLength} />
        <PasswordField control={passwordForm.control} name="confirmPassword" label="새 비밀번호 확인" autocomplete="new-password" validate={(value) => value === passwordForm.getValues('newPassword') || '비밀번호가 일치하지 않습니다.'} />
        <Text color="secondary">비밀번호는 15~128자로 입력해 주세요. 변경 후 다시 로그인해야 합니다.</Text>
        <Button label="비밀번호 변경" type="submit" variant="primary" isLoading={changePassword.isPending} />
      </VStack>
    </form>}
    {section === 'withdraw' && <form noValidate onSubmit={withdrawForm.handleSubmit(({ currentPassword }) => { if (!pair) return; setMessage(null); withdraw.mutate({ currentPassword, expectedPair: pair }); })}>
      <VStack gap={3}>
        <Text>탈퇴한 계정은 로그인할 수 없습니다. 영구 삭제 전까지 이메일 인증으로 복구할 수 있습니다.</Text>
        <PasswordField control={withdrawForm.control} name="currentPassword" label="탈퇴할 계정의 비밀번호" autocomplete="current-password" />
        <Controller control={withdrawForm.control} name="confirm" rules={{ validate: (value) => value || '탈퇴 확인을 선택해 주세요.' }} render={({ field, fieldState }) => <VStack gap={1}>
          <CheckboxInput label="계정 탈퇴에 동의합니다" value={field.value} onChange={field.onChange} />
          {fieldState.error && <Text>{fieldState.error.message}</Text>}
        </VStack>} />
        <Button label="계정 탈퇴" type="submit" variant="destructive" isDisabled={!withdrawalConfirmed} isLoading={withdraw.isPending} />
      </VStack>
    </form>}
  </VStack>;
}

function PasswordField<T extends FieldValues>({ control, name, label, autocomplete, validate }: {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  autocomplete: string;
  validate?: (value: string) => true | string;
}) {
  return <Controller control={control} name={name} rules={{ required: `${label}를 입력해 주세요.`, validate }} render={({ field, fieldState }) => <TextInput
    label={label} type="password" autoComplete={autocomplete} htmlName={name} isRequired width="100%" value={field.value} onChange={(value) => field.onChange(value)}
    status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
  />} />;
}
