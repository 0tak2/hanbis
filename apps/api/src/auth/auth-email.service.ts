import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { z } from 'zod';
import type { Configuration } from '../config.js';
import type { AuthPurpose } from './auth-redis.store.js';

function normalizeSender(configured: string): string {
  const value = configured.trim();
  if (!value || /[\r\n]/.test(value)) {
    throw new Error('잘못된 이메일 발신 주소 설정입니다.');
  }
  const displayAddress = /^([^<>]*)<([^<>]*)>$/.exec(value);
  const address = displayAddress ? displayAddress[2].trim() : value;
  if ((/[<>]/.test(value) && !displayAddress) || !z.email().safeParse(address).success) {
    throw new Error('잘못된 이메일 발신 주소 설정입니다.');
  }
  return `hanbis <${address}>`;
}

@Injectable()
export class AuthEmailService {
  private readonly logger = new Logger(AuthEmailService.name);

  private readonly resend: Resend;

  private readonly from: string;

  constructor(config: ConfigService<Configuration, true>) {
    this.resend = new Resend(config.get('RESEND_API_KEY', { infer: true }));
    this.from = normalizeSender(config.get('EMAIL_FROM', { infer: true }));
  }

  async sendCode(email: string, code: string, purpose: AuthPurpose): Promise<void> {
    const subject = purpose === 'signup' ? 'hanbis 회원가입 인증' : purpose === 'password-reset' ? 'hanbis 비밀번호 재설정 인증' : 'hanbis 계정 복구 인증';
    try {
      const response = await this.resend.emails.send({
        from: this.from,
        to: email,
        subject,
        text: `인증 코드: ${code}\n10분 안에 입력해 주세요. 영문 대소문자를 구분합니다.`,
        html: `<p>인증 코드: <strong>${code}</strong></p><p>10분 안에 입력해 주세요. 영문 대소문자를 구분합니다.</p>`,
      }, {
        idempotencyKey: createHash('sha256').update(`${purpose}:${email}:${code}`).digest('hex'),
      });
      if (!response.error) {
        return;
      }
    } catch {
      this.logger.warn(`인증 메일 발송 실패 (${purpose})`);
      throw new Error('EMAIL_UNAVAILABLE');
    }
    this.logger.warn(`인증 메일 발송 실패 (${purpose})`);
    throw new Error('EMAIL_UNAVAILABLE');
  }
}
