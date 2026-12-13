import { z } from 'zod';

const siteUrlSchema = z.url().refine((value) => {
  try {
    const url = new URL(value);
    const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const allowedProtocol = url.protocol === 'https:' || (isLocal && url.protocol === 'http:');
    return !url.username && !url.password && !url.search && !url.hash && url.pathname === '/' && allowedProtocol;
  } catch {
    return false;
  }
});

export const configurationSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  AUTH_ACCESS_TOKEN_SECRET: z.string().min(32),
  AUTH_REFRESH_TOKEN_SECRET: z.string().min(32),
  AUTH_ISSUER: z.string().min(1),
  AUTH_AUDIENCE: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().min(1),
  SITE_URL: siteUrlSchema,
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  ADMIN_API_KEY: z.string().min(32),
  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
  CDN_BASE_URL: z.url().refine((value) => {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.search && !url.hash && !url.username && !url.password;
  }),
  OG_FONT_FAMILY: z.string().default('Pretendard'),
}).refine((configuration) => new Set([
  configuration.AUTH_ACCESS_TOKEN_SECRET,
  configuration.AUTH_REFRESH_TOKEN_SECRET,
]).size === 2, { message: '인증 키는 용도별로 서로 달라야 합니다.' });

export type Configuration = z.infer<typeof configurationSchema>;

export function validateConfiguration(values: Record<string, unknown>): Configuration {
  return configurationSchema.parse(values);
}
