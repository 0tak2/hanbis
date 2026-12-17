'use client';

import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Center } from '@astryxdesign/core/Center';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { authApi, ApiResponseError } from '../lib/auth-api';
import { saveTokenPair } from '../lib/auth-session';
import { validateNicknameLength, validatePasswordLength } from '../lib/auth-form-validation';

type Mode = 'login' | 'signup' | 'password-reset' | 'recovery';
type Stage = 'email' | 'code' | 'details' | 'done';
type Fields = { email: string; password: string; code: string; nickname: string; newPassword: string; confirmPassword: string };

const headings: Record<Mode, { title: string; description: string }> = {
  login: { title: '로그인', description: '이메일과 비밀번호로 로그인해 주세요.' },
  signup: { title: '회원가입', description: '이메일 인증을 마치고 계정을 만들어 주세요.' },
  'password-reset': { title: '비밀번호 재설정', description: '가입한 이메일을 인증한 뒤 새 비밀번호를 설정해 주세요.' },
  recovery: { title: '계정 복구', description: '탈퇴한 계정의 이메일을 인증한 뒤 복구할 수 있습니다.' },
};

export function AuthFlow({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('email');
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const form = useForm<Fields>({ defaultValues: { email: '', password: '', code: '', nickname: '', newPassword: '', confirmPassword: '' } });
  const requestCode = useMutation({
    mutationFn: ({ email }: { email: string }) => mode === 'signup'
      ? authApi.requestSignupCode({ email })
      : mode === 'recovery' ? authApi.requestRecoveryCode({ email }) : authApi.requestPasswordResetCode({ email }),
    onSuccess: () => {
      setErrorMessage(null);
      setVerificationToken(null);
      setStage('code');
      setCooldown(60);
    },
    onError: (error) => setErrorMessage(messageFor(error)),
  });
  const verifyCode = useMutation({
    mutationFn: ({ email, code }: { email: string; code: string }) => mode === 'signup'
      ? authApi.verifySignupCode({ email, code })
      : mode === 'recovery' ? authApi.verifyRecoveryCode({ email, code }) : authApi.verifyPasswordResetCode({ email, code }),
    onSuccess: ({ verificationToken: token }) => {
      setErrorMessage(null);
      setVerificationToken(token);
      setStage('details');
    },
    onError: (error) => setErrorMessage(messageFor(error)),
  });
  const complete = useMutation({
    mutationFn: async (values: Fields) => {
      if (!verificationToken) throw new ApiResponseError(400, '이메일 인증을 다시 진행해 주세요.');
      if (mode === 'signup') return authApi.completeSignup({ verificationToken, nickname: values.nickname, password: values.newPassword });
      if (mode === 'recovery') return authApi.completeRecovery({ verificationToken, newPassword: values.newPassword });
      await authApi.completePasswordReset({ verificationToken, newPassword: values.newPassword });
      return undefined;
    },
    onSuccess: async (result) => {
      setErrorMessage(null);
      if (mode === 'signup' || mode === 'recovery') {
        if (!result) return;
        await saveTokenPair(result.tokens);
        router.replace('/account');
      } else {
        setVerificationToken(null);
        setStage('done');
      }
    },
    onError: (error) => setErrorMessage(messageFor(error)),
  });
  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: async (result) => {
      await saveTokenPair(result.tokens);
      router.replace('/account');
    },
    onError: (error) => setErrorMessage(messageFor(error)),
  });

  useEffect(() => {
    if (cooldown < 1) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const title = headings[mode];
  const emailRules = { required: '이메일을 입력해 주세요.', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: '올바른 이메일 주소를 입력해 주세요.' } };
  const emailField = <Controller control={form.control} name="email" rules={emailRules} render={({ field, fieldState }) => <TextInput
    label="이메일" type="email" autoComplete="email" htmlName="email" isRequired width="100%" value={field.value}
    onChange={(value) => field.onChange(value)} status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
  />} />;
  const codeField = <Controller control={form.control} name="code" rules={{ required: '이메일로 받은 인증 코드를 입력해 주세요.', pattern: { value: /^[A-Za-z0-9_-]{22}$/, message: '인증 코드 22자를 입력해 주세요.' } }} render={({ field, fieldState }) => <TextInput
    label="인증 코드" type="text" autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} autoComplete="one-time-code" htmlName="code" isRequired width="100%" value={field.value}
    onChange={(value) => field.onChange(value)} status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
  />} />;
  const newPasswordFields = <VStack gap={3}>
    <Controller control={form.control} name="newPassword" rules={{ required: '새 비밀번호를 입력해 주세요.', validate: validatePasswordLength }} render={({ field, fieldState }) => <TextInput
      label="새 비밀번호" type="password" autoComplete="new-password" htmlName="newPassword" isRequired width="100%" value={field.value}
      description="15~128자 사이로 입력해 주세요." onChange={(value) => field.onChange(value)}
      status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
    />} />
    <Controller control={form.control} name="confirmPassword" rules={{ required: '비밀번호를 다시 입력해 주세요.', validate: (value) => value === form.getValues('newPassword') || '비밀번호가 일치하지 않습니다.' }} render={({ field, fieldState }) => <TextInput
      label="새 비밀번호 확인" type="password" autoComplete="new-password" htmlName="confirmPassword" isRequired width="100%" value={field.value}
      onChange={(value) => field.onChange(value)} status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
    />} />
  </VStack>;

  const changeEmail = () => {
    setVerificationToken(null);
    setStage('email');
    setCooldown(0);
    form.setValue('code', '');
    setErrorMessage(null);
  };

  if (stage === 'done') return <AuthFrame title="비밀번호를 변경했습니다" description="새 비밀번호로 다시 로그인해 주세요.">
    <Link href="/login">로그인으로 이동</Link>
  </AuthFrame>;

  if (mode === 'login') return <AuthFrame title={title.title} description={title.description} error={errorMessage}>
    <form noValidate onSubmit={form.handleSubmit((values) => { setErrorMessage(null); login.mutate({ email: values.email, password: values.password }); })}>
      <VStack gap={4}>
        {emailField}
        <Controller control={form.control} name="password" rules={{ required: '비밀번호를 입력해 주세요.' }} render={({ field, fieldState }) => <TextInput
          label="비밀번호" type="password" autoComplete="current-password" htmlName="password" isRequired width="100%" value={field.value}
          onChange={(value) => field.onChange(value)} status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
        />} />
        <Button label="로그인" type="submit" variant="primary" size="lg" width="100%" isLoading={login.isPending} />
      </VStack>
    </form>
    <VStack gap={2}>
      <Link href="/password-reset">비밀번호를 잊으셨나요?</Link>
      <Link href="/recovery">탈퇴한 계정 복구</Link>
      <Text color="secondary">처음 오셨나요? <Link href="/signup">회원가입</Link></Text>
    </VStack>
  </AuthFrame>;

  if (stage === 'email') return <AuthFrame title={title.title} description={title.description} error={errorMessage}>
    <form noValidate onSubmit={form.handleSubmit((values) => { setErrorMessage(null); requestCode.mutate({ email: values.email }); })}>
      <VStack gap={4}>
        {emailField}
        <Button label="인증 코드 보내기" type="submit" variant="primary" size="lg" width="100%" isLoading={requestCode.isPending} />
      </VStack>
    </form>
    <Text color="secondary">계정이 확인되면 이메일로 인증 코드를 보냅니다. 도착하지 않으면 스팸함도 확인해 주세요.</Text>
    {mode === 'signup' ? <Text color="secondary">이미 계정이 있나요? <Link href="/login">로그인</Link></Text> : <Link href="/login">로그인으로 돌아가기</Link>}
  </AuthFrame>;

  if (stage === 'code') return <AuthFrame title="이메일 인증" description={`인증 코드를 ${form.getValues('email')} 주소로 보냈습니다.`} error={errorMessage}>
    <form noValidate onSubmit={form.handleSubmit(({ email, code }) => { setErrorMessage(null); verifyCode.mutate({ email, code }); })}>
      <VStack gap={4}>
        {codeField}
        <Button label="코드 확인" type="submit" variant="primary" size="lg" width="100%" isLoading={verifyCode.isPending} />
      </VStack>
    </form>
    <Button label={cooldown ? `${cooldown}초 뒤 다시 보내기` : '인증 코드 다시 보내기'} isDisabled={cooldown > 0 || requestCode.isPending} isLoading={requestCode.isPending} onClick={() => requestCode.mutate({ email: form.getValues('email') })} />
    <Button label="이메일 주소 변경" variant="ghost" onClick={changeEmail} />
  </AuthFrame>;

  return <AuthFrame title={mode === 'signup' ? '계정 정보 입력' : mode === 'recovery' ? '계정 복구' : '새 비밀번호 설정'} description={mode === 'signup' ? '닉네임과 새 비밀번호를 입력해 주세요.' : '새 비밀번호를 입력해 주세요.'} error={errorMessage}>
    <form noValidate onSubmit={form.handleSubmit((values) => { setErrorMessage(null); complete.mutate(values); })}>
      <VStack gap={4}>
        {mode === 'signup' && <Controller control={form.control} name="nickname" rules={{ required: '닉네임을 입력해 주세요.', validate: validateNicknameLength }} render={({ field, fieldState }) => <TextInput
          label="닉네임" autoComplete="nickname" htmlName="nickname" isRequired width="100%" value={field.value} onChange={(value) => field.onChange(value)}
          status={fieldState.error ? { type: 'error', message: fieldState.error.message } : undefined}
        />} />}
        {newPasswordFields}
        <Button label={mode === 'signup' ? '회원가입 완료' : mode === 'recovery' ? '계정 복구' : '비밀번호 변경'} type="submit" variant="primary" size="lg" width="100%" isLoading={complete.isPending} />
      </VStack>
    </form>
    <Button label="이메일 인증 다시 하기" variant="ghost" onClick={changeEmail} />
  </AuthFrame>;
}

function messageFor(error: unknown) {
  if (error instanceof Error) return error.message;
  return '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

function AuthFrame({ title, description, error, children }: { title: string; description: string; error?: string | null; children: React.ReactNode }) {
  return <Center axis="horizontal" padding={4}>
    <VStack width="100%" maxWidth={480} gap={4}>
      <Card width="100%" padding={6}>
        <VStack gap={5}>
          <VStack gap={2}>
            <Heading level={1}>{title}</Heading>
            <Text color="secondary">{description}</Text>
          </VStack>
          {error && <Banner status="error" title={error} />}
          {children}
        </VStack>
      </Card>
    </VStack>
  </Center>;
}
