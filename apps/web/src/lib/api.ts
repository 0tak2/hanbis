import 'server-only';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';

export async function api<T>(path: string): Promise<T> {
  await connection();
  const response = await fetch(`${process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000'}${path}`, {
    cache: 'no-store', signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('식단을 불러오지 못했습니다.');
  return response.json() as Promise<T>;
}
