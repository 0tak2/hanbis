import { z } from 'zod';

export const emailSchema = z.string().transform((value) => value.trim().toLowerCase()).pipe(z.email().max(254));
export const nicknameSchema = z.string().transform((value) => value.normalize('NFC').trim()).refine((value) => {
  const length = Array.from(value).length;
  return length >= 1 && length <= 30;
}, '닉네임은 1~30자여야 합니다.');
export const newPasswordSchema = z.string().transform((value) => value.normalize('NFC')).refine((value) => {
  const length = Array.from(value).length;
  return length >= 15 && length <= 128;
}, '비밀번호는 15~128자여야 합니다.');
export const currentPasswordSchema = z.string().min(1).max(1024);
