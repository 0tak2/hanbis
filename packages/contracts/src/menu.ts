export interface MenuInput {
  items: string[];
  sourceUrl: string;
  publishedAt: string | null;
  photoUrls: string[];
}

export interface DailyMenu extends MenuInput {
  id: string;
  hanbiId: string;
  mealDate: string;
  createdAt: string;
  updatedAt: string;
  ogImageUrl: string | null;
}

export interface MenuPage {
  items: DailyMenu[];
  nextCursor: string | null;
}

export interface MenuOg {
  imageUrl: string | null;
  width: number;
  height: number;
}
