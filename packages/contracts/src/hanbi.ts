import type { DailyMenu } from './menu';

export interface HanbiInput {
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  /** 0 = Sunday, 6 = Saturday; null = unknown. */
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

export interface TodayResponse {
  date: string;
  hanbis: HanbiToday[];
}
