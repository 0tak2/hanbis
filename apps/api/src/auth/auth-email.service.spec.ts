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

describe('AuthEmailService', () => {
  function service(from: string) {
    const config = new ConfigService<Configuration, true>(configurationSchema.parse({
      ...process.env,
      RESEND_API_KEY: 're_test-key',
      EMAIL_FROM: from,
    }));
    return new AuthEmailService(config);
  }

  beforeEach(() => {
    send.mockReset().mockResolvedValue({ error: null });
  });

  it('가입 코드를 hanbis 발신 주소로 중복 없이 보낸다', async () => {
    await service('기존 표시명 <sender@example.com>').sendCode('user@example.com', 'AbCdEf0123456789_-abcd', 'signup');
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'hanbis <sender@example.com>', subject: 'hanbis 회원가입 인증', html: expect.stringContaining('AbCdEf0123456789_-abcd'), text: expect.stringContaining('AbCdEf0123456789_-abcd') }),
      expect.objectContaining({ idempotencyKey: expect.any(String) }),
    );
  });

  it('표시명이 없는 주소도 hanbis 표시명으로 보내고 잘못된 주소를 거부한다', async () => {
    await service('sender@example.com').sendCode('user@example.com', 'AbCdEf0123456789_-abcd', 'signup');
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ from: 'hanbis <sender@example.com>' }), expect.any(Object));
    expect(() => service('not-an-email')).toThrow();
    expect(() => service('Sender <sender@example.com>\r\nBcc: someone@example.com')).toThrow();
  });
});
