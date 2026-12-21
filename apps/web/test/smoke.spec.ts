import { createServer, type Server } from 'node:http';
import { test, expect } from '@playwright/test';
import { handleTestCors } from './api-cors';
import type { HanbiDto } from '../src/dto/hanbi';
import type { DailyMenuDto } from '../src/dto/menu';

const hanbi: HanbiDto = { id: '9007199254740993', name: '서울숲 한뷔', address: '서울특별시 성동구',
  latitude: null, longitude: null, businessDays: [1, 2, 3, 4, 5], businessHours: '11:00~14:00', isClosed: false };
const otherHanbiId = '9007199254740994';
const otherHanbi = { ...hanbi, id: otherHanbiId, name: '다른 한뷔' };
const missingHanbi = { ...hanbi, id: '9007199254740995', name: '미등록 매장' };
const menu: DailyMenuDto = { id: '1', hanbiId: hanbi.id, mealDate: '2026-11-29', items: ['제육볶음', '김치찌개', '잡채', '계란말이', '감자조림', '콩나물무침', '깍두기'],
  sourceUrl: 'https://example.com/menu', publishedAt: null, photoUrls: ['https://cdn.example.com/food-photos/1.png', 'https://cdn.example.com/food-photos/2.png', 'https://cdn.example.com/food-photos/3.png'],
  createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z', ogImageUrl: null };
const olderPhotoUrls = ['https://cdn.example.com/food-photos/21.png', 'https://cdn.example.com/food-photos/22.png'];
const ogUrl = 'https://cdn.example.com/og/daily-menu.png';
let server: Server;
let failOg = false;
let failNextPage = false;
let cursorRequests = 0;
let repeatNextCursor = false;
let historyPhotos: string[][];

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    if (handleTestCors(request, response)) return;
    const url = new URL(request.url!, 'http://localhost');
    const path = url.pathname;
    let value: unknown;
    if (path === '/api/v1/hanbis') value = { date: menu.mealDate, hanbis: [{ ...hanbi, menu, isLiked: false }, { ...otherHanbi, menu: { ...menu, hanbiId: otherHanbiId, items: ['다른 매장 메뉴'] }, isLiked: false }, { ...missingHanbi, menu: null, isLiked: false }] };
    else if (path === `/api/v1/hanbis/${hanbi.id}`) value = hanbi;
    else if (path === `/api/v1/hanbis/${otherHanbiId}`) value = otherHanbi;
    else if ((path === `/api/v1/hanbis/${hanbi.id}/menus` || path === `/api/v1/hanbis/${otherHanbiId}/menus`) && !url.searchParams.has('date')) {
      const next = url.searchParams.has('cursor');
      if (path.includes(otherHanbiId)) value = { items: [{ ...menu, id: 'other-menu', hanbiId: otherHanbiId, items: ['다른 매장 메뉴'] }], nextCursor: null };
      else if (next) {
        cursorRequests += 1;
        await new Promise((resolve) => setTimeout(resolve, 150));
        if (failNextPage) {
          failNextPage = false;
          response.statusCode = 503;
          value = { message: '일시적인 오류' };
        } else value = repeatNextCursor
          ? { items: [{ ...menu, id: '20', mealDate: '2026-10-03' }, { ...menu, id: '21', mealDate: '2026-10-02' }], nextCursor: 'next-page' }
          : { items: Array.from({ length: 2 }, (_, index) => ({ ...menu,
            id: String(index + 21), mealDate: `2026-10-${String(2 - index).padStart(2, '0')}`, photoUrls: [olderPhotoUrls[index]] })), nextCursor: null };
      } else value = { items: Array.from({ length: 20 }, (_, index) => ({ ...menu,
        id: String(index + 1), mealDate: `2026-10-${String(22 - index).padStart(2, '0')}`, photoUrls: historyPhotos[index] ?? [] })), nextCursor: 'next-page' };
    } else if (path === `/api/v1/hanbis/${hanbi.id}/menus` && url.searchParams.get('date') === menu.mealDate) value = menu;
    else if (path === `/api/v1/hanbis/${hanbi.id}/menus/og` && url.searchParams.get('date') === menu.mealDate) {
      response.statusCode = failOg ? 503 : 200;
      value = { imageUrl: ogUrl, width: 1200, height: 630 };
    } else { response.statusCode = 404; value = { message: '찾을 수 없습니다.' }; }
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(value));
  });
  await new Promise<void>((resolve) => server.listen(4411, '127.0.0.1', resolve));
});
test.afterAll(async () => { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); });
test.beforeEach(() => {
  failOg = false;
  failNextPage = false;
  cursorRequests = 0;
  repeatNextCursor = false;
  historyPhotos = Array.from({ length: 20 }, () => menu.photoUrls);
});

for (const { label, initialPhotos, expectedPhotos, photoSections } of [
  { label: '0장', initialPhotos: [], expectedPhotos: [], photoSections: 2 },
  { label: '1장', initialPhotos: [[], menu.photoUrls.slice(0, 1)], expectedPhotos: menu.photoUrls.slice(0, 1), photoSections: 2 },
  { label: '2장', initialPhotos: [menu.photoUrls.slice(0, 2)], expectedPhotos: menu.photoUrls.slice(0, 2), photoSections: 1 },
  { label: '3장 이상', initialPhotos: [[], menu.photoUrls.slice(0, 1), menu.photoUrls.slice(1)], expectedPhotos: menu.photoUrls.slice(0, 2), photoSections: 2 },
]) {
  test(`식단 이미지 ${label}에서 이력 전체의 이미지 다운로드를 최대 2장으로 제한한다`, async ({ page }) => {
    historyPhotos = initialPhotos;
    const requestedPhotos = new Set<string>();
    await page.route('https://cdn.example.com/food-photos/**', (route) => {
      requestedPhotos.add(route.request().url());
      return route.fulfill({ contentType: 'image/png',
        body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1kAAAAASUVORK5CYII=', 'base64') });
    });
    await page.goto(`/hanbis/${hanbi.id}`);
    await expect(page.locator('article')).toHaveCount(20);
    const photos = page.locator('article img');
    await expect(photos).toHaveCount(expectedPhotos.length);
    expect(await photos.evaluateAll((elements) => elements.map((element) => element.getAttribute('src')))).toEqual(expectedPhotos);

    await page.getByRole('button', { name: '이전 식단 더 보기' }).click();
    await expect(page.locator('article')).toHaveCount(22);
    const allExpectedPhotos = [...expectedPhotos, ...olderPhotoUrls.slice(0, 2 - expectedPhotos.length)];
    await expect(photos).toHaveCount(2);
    expect(await photos.evaluateAll((elements) => elements.map((element) => element.getAttribute('src')))).toEqual(allExpectedPhotos);
    await expect(page.getByRole('heading', { name: '오늘의 음식 사진' })).toHaveCount(photoSections);
    for (const photo of await photos.all()) {
      await photo.scrollIntoViewIfNeeded();
      await expect(photo).toHaveJSProperty('naturalWidth', 1);
    }
    expect(requestedPhotos).toEqual(new Set(allExpectedPhotos));
  });
}

test('식단 이력 페이지 오류 재시도와 중복 커서·항목을 처리하고 매장 변경 시 초기화한다', async ({ page }) => {
  cursorRequests = 0;
  failNextPage = true;
  repeatNextCursor = true;
  await page.goto(`/hanbis/${hanbi.id}`);
  const moreButton = page.getByRole('button', { name: '이전 식단 더 보기' });
  await moreButton.click();
  await expect(page.getByText('이전 식단을 불러오지 못했어요. 다시 시도해 주세요.')).toBeVisible();
  await expect(page.locator('article')).toHaveCount(20);
  await moreButton.evaluate((element) => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await expect(page.locator('article')).toHaveCount(21);
  await expect(page.getByText('모아둔 식단을 모두 확인했어요.')).toBeVisible();
  expect(cursorRequests).toBe(2);

  await page.getByRole('link', { name: '오늘 식단' }).click();
  await expect(page.getByRole('heading', { name: '오늘의 식단' })).toBeVisible();
  await page.getByRole('link', { name: /다른 한뷔/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/hanbis/${otherHanbiId}$`));
  await expect(page.getByText('다른 매장 메뉴').filter({ visible: true })).toHaveCount(1);
  await expect(page.getByText('제육볶음', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '다른 한뷔', exact: true })).toBeVisible();
});

for (const width of [375, 1280]) {
  test(`너비 ${width}px에서 홈·페이지 이동·일자별 상세를 표시한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ colorScheme: 'light' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('https://cdn.example.com/**', (route) => route.fulfill({ contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1kAAAAASUVORK5CYII=', 'base64') }));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '오늘의 식단' })).toBeVisible();
    await expect(page.getByText('제육볶음')).toBeVisible();
    await expect(page.getByText('깍두기', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '한비 홈' })).toHaveText('🤤 hanbi');
    await expect(page.locator('.astryx-layout-header')).toHaveCSS('border-top-width', '0px');
    await expect(page.getByText('직장인의 든든한 점심')).toHaveCount(0);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(252, 252, 251)');
    await expect(page.getByText('2026년 11월 29일 일요일', { exact: true })).toHaveCSS('color', 'rgb(109, 82, 0)');
    await expect(page.locator('[data-variant=green]').first()).toHaveCSS('background-color', 'rgb(240, 244, 238)');
    await expect(page.locator('[data-variant=gray]').first()).toHaveCSS('background-color', 'rgb(245, 245, 243)');
    await expect(page.getByText('오늘 식단 미등록')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    await page.goto(`/hanbis/${hanbi.id}`);
    await page.getByRole('button', { name: '이전 식단 더 보기' }).click();
    await expect(page.locator('article')).toHaveCount(22);
    await expect(page.locator('article img')).toHaveCount(2);
    await expect(page.getByText('모아둔 식단을 모두 확인했어요.')).toBeVisible();
    await page.goto(`/hanbis/${hanbi.id}/menus/${menu.mealDate}`);
    await expect(page.getByRole('heading', { name: hanbi.name, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: '오늘의 음식 사진' })).toBeVisible();
    await expect(page.locator('article img')).toHaveCount(menu.photoUrls.length);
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
    // 스트리밍된 찾을 수 없음 화면은 하이드레이션 이후 확정된다.
    await expect(page.getByRole('heading', { name: '매장을 찾을 수 없어요.' })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
    await expect(page.locator(`meta[property="og:image"][content="${ogUrl}"]`)).toHaveCount(0);
  }
});
