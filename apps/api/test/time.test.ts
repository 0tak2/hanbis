import { describe, expect, it } from 'vitest';
import { cronIsDue, koreaDate, minuteSlot } from '../src/time';
import { dateSchema, decodeCursor } from '../src/queries';

describe('Korean dates and schedules', () => {
  it('uses the publication date across Korea midnight', () => {
    expect(koreaDate(new Date('2026-11-21T14:59:59Z'))).toBe('2026-11-21');
    expect(koreaDate(new Date('2026-11-21T15:00:00Z'))).toBe('2026-11-22');
  });
  it('runs at 10:00 Korea time, including weekends, without catching up missed slots', () => {
    expect(cronIsDue('0 10 * * *', new Date('2026-11-22T01:00:45Z'))).toBe(true);
    expect(cronIsDue('0 10 * * *', new Date('2026-11-22T01:01:00Z'))).toBe(false);
    expect(cronIsDue('0 10 * * *', new Date('2026-11-22T10:00:00Z'))).toBe(false);
    expect(minuteSlot(new Date('2026-11-22T01:00:45Z')).toISOString()).toBe('2026-11-22T01:00:00.000Z');
  });
  it('rejects sub-minute and invalid cron expressions', () => {
    expect(() => cronIsDue('0 0 10 * * *', new Date())).toThrow();
    expect(() => cronIsDue('invalid', new Date())).toThrow();
  });
  it('rejects impossible dates and malformed cursors', () => {
    expect(dateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(dateSchema.safeParse('2024-02-29').success).toBe(true);
    expect(() => decodeCursor('invalid')).toThrow();
  });
});
