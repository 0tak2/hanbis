import { notFound } from 'next/navigation';

export function validateId(id: string): void {
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > BigInt('9223372036854775807')) notFound();
}
export function validateDate(date: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) notFound();
  const parsed = new Date(`${date}T00:00:00Z`);
  if (date < '1900-01-01' || date > '2200-12-31' || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) notFound();
}
