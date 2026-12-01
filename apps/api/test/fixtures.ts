import { vi } from 'vitest';
export const hanbiRow = {
  id: 1n, name: '테스트 한뷔', address: null, latitude: null, longitude: null,
  businessDaysKnown: false, businessDays: null, businessHours: null, isClosed: false,
  createdAt: new Date('2026-11-29T00:00:00Z'), updatedAt: new Date('2026-11-29T00:00:00Z'),
};
export const menuRow = {
  id: 2n, hanbiId: 1n, mealDate: '2026-11-29', items: ['밥', '국'], photoUrls: [],
  sourceUrl: 'https://example.com/post', publishedAt: null, ogImageUrl: null,
  createdAt: new Date('2026-11-29T00:00:00Z'), updatedAt: new Date('2026-11-29T00:00:00Z'),
};
export const transactionMock = () => ({ withTransaction: vi.fn(async (action: () => Promise<unknown>) => action()) });
