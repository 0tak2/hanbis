import type { DailyMenu } from './menu';

export interface HanbiInput {
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  /** 일요일은 0, 토요일은 6이며 null은 미확인 상태다. */
  businessDays: number[] | null;
  businessHours: string | null;
  isClosed: boolean;
}

export interface Hanbi extends HanbiInput {
  id: string;
}

export interface HanbiToday extends Hanbi {
  menu: DailyMenu | null;
}

export interface HanbiTodayWithLike extends HanbiToday {
  isLiked: boolean;
}

export interface TodayResponse {
  date: string;
  hanbis: HanbiTodayWithLike[];
}

export interface HanbiLikePage {
  items: HanbiToday[];
  nextCursor: string | null;
}
