import { z } from 'zod';

export const configurationSchema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  REDIS_URL: z.string().min(1),
  AUTH_ACCESS_TOKEN_SECRET: z.string().min(32),
  AUTH_REFRESH_TOKEN_SECRET: z.string().min(32),
  AUTH_CHALLENGE_SECRET: z.string().min(32),
  AUTH_ISSUER: z.string().min(1),
  AUTH_AUDIENCE: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().min(1),
  SITE_URL: z.url(),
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
});

export type Configuration = z.infer<typeof configurationSchema>;

export function validateConfiguration(values: Record<string, unknown>): Configuration {
  return configurationSchema.parse(values);
}
