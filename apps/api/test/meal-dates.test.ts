import { describe, expect, it } from 'vitest';
import { extractDates, resolveMealDate } from '../src/meal-dates';

const published = new Date('2026-11-20T06:56:00Z');

describe('source meal dates', () => {
  it('uses the meal date printed in the image, not its earlier publication date', () => {
    const result = resolveMealDate([{ source: 'image:1', text: '점심\n11월 23일(월)\n등심돈까스' }], published);
    expect(result.mealDate?.toISOString().slice(0, 10)).toBe('2026-11-23');
    expect(result.mealDateStatus).toBe('CONFIRMED');
    expect(result.mealDateEvidence[0].source).toBe('image:1');
  });
  it.each(['2026-11-23', '2026. 11. 23', '2026/11/23', '2026년 11월 23일', '11/23', '11.23', '11월23일'])('supports explicit source date: %s', (text) => {
    expect(extractDates(text, published, 'caption')[0]?.date).toBe('2026-11-23');
  });
  it('infers only the year, choosing the year nearest the publication date', () => {
    expect(extractDates('1월 2일', new Date('2026-12-31T00:00:00Z'), 'image')[0].date).toBe('2027-01-02');
    expect(extractDates('12월 31일', new Date('2027-01-01T00:00:00Z'), 'image')[0].date).toBe('2026-12-31');
  });
  it('falls back to the source date when content contains no date', () => {
    const result = resolveMealDate([{ source: 'caption', text: '오늘도 맛있는 점심' }], published);
    expect(result.mealDate?.toISOString().slice(0, 10)).toBe('2026-11-20');
    expect(result.mealDateBasis).toBe('SOURCE_METADATA');
  });
  it('falls back to the Korean scrape date only when content and source dates are absent', () => {
    const result = resolveMealDate([{ source: 'image', text: '제육볶음' }], null, new Date('2026-11-22T15:01:00Z'));
    expect(result.mealDate?.toISOString().slice(0, 10)).toBe('2026-11-23');
    expect(result.mealDateBasis).toBe('SCRAPED_AT');
  });
  it('still prefers content when the source timestamp is absent', () => {
    const result = resolveMealDate([{ source: 'image', text: '11월 25일' }], null, new Date('2026-11-22T00:00:00Z'));
    expect(result.mealDate?.toISOString().slice(0, 10)).toBe('2026-11-25');
    expect(result.mealDateBasis).toBe('CONTENT');
  });
  it('does not guess when dates conflict or a weekly menu contains several dates', () => {
    const result = resolveMealDate([
      { source: 'caption', text: '11/23 식단' }, { source: 'image:1', text: '11월 24일' },
    ], published);
    expect(result.mealDateStatus).toBe('CONFLICT');
    expect(result.mealDate).toBeNull();
    expect(resolveMealDate([{ source: 'image', text: '11/23 ~ 11/27' }], published).mealDateStatus).toBe('CONFLICT');
  });
  it('deduplicates repeated dates and rejects impossible calendar dates', () => {
    expect(resolveMealDate([{ source: 'image', text: '11/23\n11월23일' }], published).mealDateStatus).toBe('CONFIRMED');
    expect(extractDates('2026-02-30', published, 'image')).toEqual([]);
  });
});
