import { createServer, type Server } from 'node:http';
import { test, expect } from '@playwright/test';
import type { HanbiDto } from '../src/dto/hanbi';
import type { DailyMenuDto } from '../src/dto/menu';

const hanbi: HanbiDto = { id: '9007199254740993', name: '서울숲 한뷔', address: '서울특별시 성동구',
  latitude: null, longitude: null, businessDays: [1, 2, 3, 4, 5], businessHours: '11:00~14:00', isClosed: false };
const menu: DailyMenuDto = { id: '1', hanbiId: hanbi.id, mealDate: '2026-11-29', items: ['제육볶음', '김치찌개'],
  sourceUrl: 'https://example.com/menu', publishedAt: null, photoUrls: ['https://cdn.example.com/food-photos/1.png'],
  createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z', ogImageUrl: null };
const ogUrl = 'https://cdn.example.com/og/daily-menu.png';
let server: Server;
let failOg = false;

test.beforeAll(async () => {
  server = createServer((request, response) => {
    const url = new URL(request.url!, 'http://localhost');
    const path = url.pathname;
    let value: unknown;
    if (path === '/api/hanbis') value = { date: menu.mealDate, hanbis: [{ ...hanbi, menu }] };
    else if (path === `/api/hanbis/${hanbi.id}`) value = hanbi;
    else if (path === `/api/hanbis/${hanbi.id}/menus` && !url.searchParams.has('date')) {
      const next = url.searchParams.has('cursor');
      value = { items: Array.from({ length: next ? 2 : 20 }, (_, index) => ({ ...menu,
        id: String(index + (next ? 21 : 1)), mealDate: `2026-10-${String(22 - index - (next ? 20 : 0)).padStart(2, '0')}` })),
      nextCursor: next ? null : 'next-page' };
    } else if (path === `/api/hanbis/${hanbi.id}/menus` && url.searchParams.get('date') === menu.mealDate) value = menu;
    else if (path === `/api/hanbis/${hanbi.id}/menus/og` && url.searchParams.get('date') === menu.mealDate) {
      response.statusCode = failOg ? 503 : 200;
      value = { imageUrl: ogUrl, width: 1200, height: 630 };
    } else { response.statusCode = 404; value = { message: '찾을 수 없습니다.' }; }
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(value));
  });
  await new Promise<void>((resolve) => server.listen(4411, '127.0.0.1', resolve));
});
test.afterAll(async () => { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); });

for (const width of [375, 1280]) {
  test(`너비 ${width}px에서 홈·페이지 이동·일자별 상세를 표시한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('https://cdn.example.com/**', (route) => route.fulfill({ contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1kAAAAASUVORK5CYII=', 'base64') }));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '오늘, 한뷔 어때요?' })).toBeVisible();
    await expect(page.getByText('제육볶음')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    await page.goto(`/hanbis/${hanbi.id}`);
    await page.getByRole('button', { name: '이전 식단 더 보기' }).click();
    await expect(page.locator('article')).toHaveCount(22);
    await expect(page.getByText('모아둔 식단을 모두 확인했어요.')).toBeVisible();
    await page.goto(`/hanbis/${hanbi.id}/menus/${menu.mealDate}`);
    await expect(page.getByRole('heading', { name: hanbi.name, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: '오늘의 음식 사진' })).toBeVisible();
    expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toBe(ogUrl);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    expect(errors).toEqual([]);
  });
}

test('크롤러 초기 HTML에 일자별 CDN OG와 대표 URL을 제공한다', async ({ request }) => {
  const response = await request.get(`/hanbis/${hanbi.id}/menus/${menu.mealDate}`, { headers: { 'User-Agent': 'kakaotalk-scrap/1.0' } });
  expect(response.status()).toBe(200);
  const head = (await response.text()).split('</head>')[0];
  expect(head).toContain(`<meta property="og:image" content="${ogUrl}"`);
  expect(head).toContain(`https://hanbis.example.com/hanbis/${hanbi.id}/menus/${menu.mealDate}`);
});

test('이미지 API 실패 시 식단과 기본 OG를 유지한다', async ({ request }) => {
  failOg = true;
  try {
    const response = await request.get(`/hanbis/${hanbi.id}/menus/${menu.mealDate}`);
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html.split('</head>')[0]).toContain('https://hanbis.example.com/opengraph-image');
    expect(html).toContain('제육볶음');
  } finally { failOg = false; }
});

test('잘못된 ID와 날짜에 검색 제외된 찾을 수 없음 화면을 표시한다', async ({ page }) => {
  for (const path of ['/hanbis/9223372036854775808', `/hanbis/${hanbi.id}/menus/2026-02-30`]) {
    await page.goto(path);
    // Next resolves the streamed notFound boundary during hydration.
    await expect(page.getByRole('heading', { name: '한뷔를 찾을 수 없어요.' })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
    await expect(page.locator(`meta[property="og:image"][content="${ogUrl}"]`)).toHaveCount(0);
  }
});
