import { getTableColumns, getTableName, sql } from 'drizzle-orm';
import { dailyMenus, dailyMenuItems, dailyMenuPhotos, hanbis, hanbiBusinessDays, menuOgImages } from './schema.js';

// 단일 테이블 조회에서 Drizzle이 컬럼 접두사를 제거하므로 외부 참조는 식별자로 명시한다.
const hanbiId = sql`${sql.identifier(getTableName(hanbis))}.${sql.identifier(hanbis.id.name)}`;
const menuId = sql`${sql.identifier(getTableName(dailyMenus))}.${sql.identifier(dailyMenus.id.name)}`;

// 배열은 조회 결과에서만 조립하고 저장은 정규화된 자식 테이블에 한다.
export const hanbiProjection = {
  ...getTableColumns(hanbis),
  businessDays: sql<number[] | null>`CASE WHEN ${hanbis.businessDaysKnown} THEN ARRAY(
    SELECT ${hanbiBusinessDays.day} FROM ${hanbiBusinessDays}
    WHERE ${hanbiBusinessDays.hanbiId} = ${hanbiId} ORDER BY ${hanbiBusinessDays.day}
  ) ELSE NULL END`,
};

export const menuProjection = {
  ...getTableColumns(dailyMenus),
  items: sql<string[]>`ARRAY(SELECT ${dailyMenuItems.name} FROM ${dailyMenuItems}
    WHERE ${dailyMenuItems.menuId} = ${menuId} ORDER BY ${dailyMenuItems.position})`,
  photoUrls: sql<string[]>`ARRAY(SELECT ${dailyMenuPhotos.url} FROM ${dailyMenuPhotos}
    WHERE ${dailyMenuPhotos.menuId} = ${menuId} ORDER BY ${dailyMenuPhotos.position})`,
  ogImageUrl: sql<string | null>`(SELECT ${menuOgImages.imageUrl} FROM ${menuOgImages}
    WHERE ${menuOgImages.menuId} = ${menuId})`,
};
