import { ConfigService } from '@nestjs/config';
import { configurationSchema } from '../config.js';
import sharp from 'sharp';
import { OgRenderer } from './og-renderer.js';

describe('식단 PNG 렌더링', () => {
  it('Pretendard로 한글과 마크업을 파일 저장 없이 렌더링한다', async () => {
    const bytes = await new OgRenderer(new ConfigService(configurationSchema.parse(process.env))).render({ name: '테스트 매장 <서울숲> & 식당', date: '2026-11-29', items: ['제육볶음', '김치찌개', '<b>밥</b>'] });
    expect(await sharp(bytes).metadata()).toMatchObject({ width: 1200, height: 630, format: 'png' });
    expect(bytes.length).toBeGreaterThan(1000);
  });
  it('긴 이름과 메뉴 목록을 고정 PNG 크기에 맞춰 요약한다', async () => {
    const bytes = await new OgRenderer(new ConfigService(configurationSchema.parse(process.env))).render({ name: '긴 한식뷔페 매장 이름 '.repeat(20), date: '2026-11-29',
      items: Array.from({ length: 100 }, (_, index) => `${index}번째 아주 긴 메뉴 이름 `.repeat(10)) });
    expect(await sharp(bytes).metadata()).toMatchObject({ width: 1200, height: 630 });
  });
});
