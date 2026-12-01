import { getTableColumns, getTableName, sql } from 'drizzle-orm';
import { dailyMenus, dailyMenuItems, dailyMenuPhotos, hanbis, hanbiBusinessDays, menuOgImages } from './schema.js';

// Keep outer references explicitly qualified: Drizzle removes Column qualifiers in
// single-table SELECT projections, which would bind `id` to the child table.
const hanbiId = sql`${sql.identifier(getTableName(hanbis))}.${sql.identifier(hanbis.id.name)}`;
const menuId = sql`${sql.identifier(getTableName(dailyMenus))}.${sql.identifier(dailyMenus.id.name)}`;

// Arrays are API read projections; persisted values remain normalized child rows.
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
