export enum AuthEmailTemplate {
  Signup = 'signup',
  PasswordReset = 'password-reset',
  Recovery = 'recovery',
}

const verificationCodeBody = {
  text: '인증 코드: {{code}}\n10분 안에 입력해 주세요. 영문 대소문자를 구분합니다.',
  html: '<p>인증 코드: <strong>{{code}}</strong></p><p>10분 안에 입력해 주세요. 영문 대소문자를 구분합니다.</p>',
};

export const authEmailTemplates: Record<AuthEmailTemplate, { subject: string; text: string; html: string }> = {
  [AuthEmailTemplate.Signup]: {
    subject: 'hanbis 회원가입 인증',
    ...verificationCodeBody,
  },
  [AuthEmailTemplate.PasswordReset]: {
    subject: 'hanbis 비밀번호 재설정 인증',
    ...verificationCodeBody,
  },
  [AuthEmailTemplate.Recovery]: {
    subject: 'hanbis 계정 복구 인증',
    ...verificationCodeBody,
  },
};
