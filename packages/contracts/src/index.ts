export type OcrStatus = 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';
export type MealDateStatus = 'PENDING' | 'CONFIRMED' | 'UNRESOLVED' | 'CONFLICT';
export type MealDateBasis = 'CONTENT' | 'SOURCE_METADATA' | 'SCRAPED_AT';

export interface OcrLine {
  text: string;
  confidence: number;
  polygon: number[][];
}

export interface OcrResult {
  text: string;
  lines: OcrLine[];
  model: string;
}

export interface MenuImage {
  id: string;
  position: number;
  url: string;
  ocrStatus: OcrStatus;
  ocrText: string | null;
}

export interface MenuPost {
  id: string;
  sourceUrl: string;
  publishedAt: string | null;
  scrapedAt: string;
  mealDate: string | null;
  mealDateStatus: MealDateStatus;
  mealDateBasis: MealDateBasis | null;
  caption: string | null;
  images: MenuImage[];
}

export interface Hanbi {
  id: string;
  name: string;
}

export interface HanbiToday extends Hanbi {
  menus: MenuPost[];
}

export interface TodayResponse {
  date: string;
  hanbis: HanbiToday[];
}

export interface MenuPage {
  items: MenuPost[];
  nextCursor: string | null;
}
