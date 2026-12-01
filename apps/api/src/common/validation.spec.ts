import { dateSchema, decodeCursor, idSchema } from './validation.js';
import { coordinatesSchema, hanbiSchema, patchHanbiSchema } from '../hanbis/hanbi.dto.js';
import { createMenuSchema } from '../menus/menu.dto.js';
import { presignSchema } from '../uploads/upload.dto.js';
import { koreaDate } from '../time.js';

const menuSchema = createMenuSchema('https://cdn.example.com');

describe('요청 검증', () =>
{
  it('bigint 정밀도를 보존하고 잘못된 ID를 거부한다', () =>
  {
    expect(idSchema.parse('9223372036854775807')).toBe('9223372036854775807');
    for (const value of ['0', '-1', '01', '1.1', '9223372036854775808', 'abc'])
    {
      expect(idSchema.safeParse(value).success).toBe(false);
    }
  });
  it('달력 날짜와 한국 자정 경계를 검증한다', () =>
  {
    expect(dateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(dateSchema.safeParse('2024-02-29').success).toBe(true);
    expect(koreaDate(new Date('2026-11-29T14:59:59Z'))).toBe('2026-11-29');
    expect(koreaDate(new Date('2026-11-29T15:00:00Z'))).toBe('2026-11-30');
  });
  it('날짜 페이지 커서를 검증한다', () =>
  {
    expect(decodeCursor(Buffer.from('2026-11-29').toString('base64url'))).toBe('2026-11-29');
    expect(() => decodeCursor('invalid')).toThrow();
    expect(() => decodeCursor('a'.repeat(101))).toThrow();
  });
  it('미확인 영업 정보에 기본값을 적용하고 좌표 쌍을 검증한다', () =>
  {
    expect(hanbiSchema.parse({ name: ' 밥집 ' })).toMatchObject({ name: '밥집', address: null, businessDays: null, isClosed: false });
    expect(coordinatesSchema.safeParse({ name: '밥집', latitude: 37 }).success).toBe(false);
    expect(hanbiSchema.safeParse({ name: '밥집', businessDays: [1, 1] }).success).toBe(false);
    expect(patchHanbiSchema.safeParse({}).success).toBe(false);
    expect(patchHanbiSchema.parse({ name: '새 이름' })).toEqual({ name: '새 이름' });
  });
  it('확정 메뉴와 설정된 음식 사진 CDN 경로만 허용한다', () =>
  {
    expect(menuSchema.parse({ items: [' 자유 메뉴 '], sourceUrl: 'https://example.com/post',
      photoUrls: ['https://cdn.example.com/food-photos/a.jpg'] })).toMatchObject({ items: ['자유 메뉴'], publishedAt: null });
    for (const url of ['https://elsewhere.example/a.jpg', 'https://cdn.example.com/og/a.png',
      'https://cdn.example.com/food-photos/../og/a.png', 'https://cdn.example.com/food-photos/a.jpg?token=secret', 'not-a-url'])
    {
      expect(menuSchema.safeParse({ items: ['밥'], sourceUrl: 'https://example.com', photoUrls: [url] }).success).toBe(false);
    }
    expect(menuSchema.safeParse({ items: [], sourceUrl: 'https://example.com' }).success).toBe(false);
    expect(menuSchema.safeParse({ items: ['밥'], sourceUrl: 'javascript:alert(1)' }).success).toBe(false);
  });
  it('업로드를 지원 사진 형식과 20 MiB로 제한한다', () =>
  {
    expect(presignSchema.parse({ contentType: 'image/png', size: 20 * 1024 * 1024 }).size).toBe(20 * 1024 * 1024);
    for (const value of [{ contentType: 'image/svg+xml', size: 1 }, { contentType: 'image/png', size: 0 },
      { contentType: 'image/png', size: 20 * 1024 * 1024 + 1 }])
    {
      expect(presignSchema.safeParse(value).success).toBe(false);
    }
  });
});
