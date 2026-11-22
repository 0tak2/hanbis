import './env';
import { z } from 'zod';
import { resolve } from 'node:path';

export const settings = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(4000),
  STORAGE_DIR: z.string().default(resolve(__dirname, '../../../data/images')),
  INSTAGRAM_SESSION_PATH: z.string().default(resolve(__dirname, '../../../data/instagram/session.json')),
  INSTAGRAM_USERNAME: z.string().optional(),
  INSTAGRAM_PASSWORD: z.string().optional(),
  INSTAGRAM_TOTP_SECRET: z.string().optional(),
  OCR_URL: z.url().default('http://127.0.0.1:8000'),
  OCR_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
}).parse(process.env);
