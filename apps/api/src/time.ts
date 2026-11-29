import { CronExpressionParser } from 'cron-parser';

export const TIME_ZONE = 'Asia/Seoul';

export function koreaDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function minuteSlot(date: Date): Date {
  return new Date(Math.floor(date.getTime() / 60_000) * 60_000);
}

export function cronIsDue(cron: string, now: Date): boolean {
  if (cron.trim().split(/\s+/).length !== 5) throw new Error('크론은 분 단위 5개 필드여야 합니다.');
  const slot = minuteSlot(now);
  const next = CronExpressionParser.parse(cron, {
    currentDate: new Date(slot.getTime() - 1), tz: TIME_ZONE,
  }).next().toDate();
  return next.getTime() === slot.getTime();
}
