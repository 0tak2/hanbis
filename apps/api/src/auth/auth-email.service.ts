import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { z } from 'zod';
import type { Configuration } from '../config.js';
import { authEmailTemplates, type AuthEmailTemplate } from './auth-email.templates.js';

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

  async sendCode(email: string, code: string, template: AuthEmailTemplate): Promise<void> {
    const { subject, text, html } = authEmailTemplates[template];
    try {
      const response = await this.resend.emails.send({
        from: this.from,
        to: email,
        subject,
        text: text.replaceAll('{{code}}', () => code),
        html: html.replaceAll('{{code}}', () => code),
      }, {
        idempotencyKey: createHash('sha256').update(`${template}:${email}:${code}`).digest('hex'),
      });
      if (!response.error) {
        return;
      }
    } catch {
      this.logger.warn(`인증 메일 발송 실패 (${template})`);
      throw new Error('EMAIL_UNAVAILABLE');
    }
    this.logger.warn(`인증 메일 발송 실패 (${template})`);
    throw new Error('EMAIL_UNAVAILABLE');
  }
}
