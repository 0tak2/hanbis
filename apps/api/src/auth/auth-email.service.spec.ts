import { ConfigService } from '@nestjs/config';
import { vi } from 'vitest';
import { configurationSchema, type Configuration } from '../config.js';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('resend', () => ({
  Resend: class {
    emails = { send };
  },
}));

import { AuthEmailService } from './auth-email.service.js';
import { AuthEmailTemplate } from './auth-email.templates.js';

describe('AuthEmailService', () => {
  function service(from: string) {
    const config = new ConfigService<Configuration, true>(configurationSchema.parse({ ...process.env, EMAIL_FROM: from }));
    return new AuthEmailService(config);
  }

  beforeEach(() => {
    send.mockReset().mockResolvedValue({ error: null });
  });

  it('각 인증 목적에 맞는 제목과 코드를 보내고 발신 표시명을 통일한다', async () => {
    const email = service('기존 표시명 <sender@example.com>');
    const code = 'AbCdEf0123456789_-abcd';

    await email.sendCode('user@example.com', code, AuthEmailTemplate.Signup);
    await email.sendCode('user@example.com', code, AuthEmailTemplate.PasswordReset);
    await email.sendCode('user@example.com', code, AuthEmailTemplate.Recovery);

    const body = {
      text: `인증 코드: ${code}\n10분 안에 입력해 주세요. 영문 대소문자를 구분합니다.`,
      html: `<p>인증 코드: <strong>${code}</strong></p><p>10분 안에 입력해 주세요. 영문 대소문자를 구분합니다.</p>`,
    };
    expect(send).toHaveBeenNthCalledWith(1, expect.objectContaining({ from: 'hanbis <sender@example.com>', subject: 'hanbis 회원가입 인증', ...body }), expect.objectContaining({ idempotencyKey: expect.any(String) }));
    expect(send).toHaveBeenNthCalledWith(2, expect.objectContaining({ subject: 'hanbis 비밀번호 재설정 인증', ...body }), expect.any(Object));
    expect(send).toHaveBeenNthCalledWith(3, expect.objectContaining({ subject: 'hanbis 계정 복구 인증', ...body }), expect.any(Object));
  });

  it('표시명이 없는 주소도 hanbis 표시명으로 보내고 잘못된 주소를 거부한다', async () => {
    await service('sender@example.com').sendCode('user@example.com', 'AbCdEf0123456789_-abcd', AuthEmailTemplate.Signup);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ from: 'hanbis <sender@example.com>' }), expect.any(Object));

    expect(() => service('not-an-email')).toThrow();
    expect(() => service('Sender <sender@example.com>\r\nBcc: someone@example.com')).toThrow();
  });
});
