import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export const idSchema = z.string().regex(/^[1-9]\d{0,18}$/).refine((value) => /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n);
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) =>
{
  const date = new Date(`${value}T00:00:00Z`);
  return value >= '1900-01-01' && value <= '2200-12-31' && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
});
export const httpUrlSchema = z.url().max(2048).pipe(z.string().refine((value) =>
{
  const url = new URL(value);
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
}));

export function validate<T>(schema: z.ZodType<T>, value: unknown): T
{
  const result = schema.safeParse(value);
  if (!result.success)
  {
    throw new BadRequestException('잘못된 요청 형식입니다.');
  }
  return result.data;
}

export function decodeCursor(cursor: string): string
{
  try
  {
    if (cursor.length > 100)
    {
      throw new Error();
    }
    return validate(dateSchema, Buffer.from(cursor, 'base64url').toString('utf8'));
  }
  catch
  {
    throw new BadRequestException('잘못된 페이지 커서입니다.');
  }
}
