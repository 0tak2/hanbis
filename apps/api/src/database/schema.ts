import { bigint, bigserial, boolean, date, doublePrecision, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const hanbis = pgTable('hanbis', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  name: text('name').notNull(),
  address: text('address'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  businessDaysKnown: boolean('business_days_known').notNull().default(false),
  businessHours: text('business_hours'),
  isClosed: boolean('is_closed').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 참조 정합성은 서비스에서 관리하며 DB 외래 키는 사용하지 않는다.
export const dailyMenus = pgTable('daily_menus', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  hanbiId: bigint('hanbi_id', { mode: 'bigint' }).notNull(),
  mealDate: date('meal_date', { mode: 'string' }).notNull(),
  sourceUrl: text('source_url').notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex('daily_menus_hanbi_date_unique').on(table.hanbiId, table.mealDate)]);

export type HanbiRow = typeof hanbis.$inferSelect;
export type DailyMenuRow = typeof dailyMenus.$inferSelect;

export const hanbiBusinessDays = pgTable('hanbi_business_days', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  hanbiId: bigint('hanbi_id', { mode: 'bigint' }).notNull(),
  day: integer('day').notNull(),
}, (table) => [uniqueIndex('hanbi_business_days_hanbi_day_unique').on(table.hanbiId, table.day)]);

export const dailyMenuItems = pgTable('daily_menu_items', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  menuId: bigint('menu_id', { mode: 'bigint' }).notNull(),
  position: integer('position').notNull(),
  name: text('name').notNull(),
}, (table) => [uniqueIndex('daily_menu_items_menu_position_unique').on(table.menuId, table.position)]);

export const dailyMenuPhotos = pgTable('daily_menu_photos', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  menuId: bigint('menu_id', { mode: 'bigint' }).notNull(),
  position: integer('position').notNull(),
  url: text('url').notNull(),
}, (table) => [uniqueIndex('daily_menu_photos_menu_position_unique').on(table.menuId, table.position)]);

export const menuOgImages = pgTable('menu_og_images', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  menuId: bigint('menu_id', { mode: 'bigint' }).notNull(),
  contentHash: text('content_hash').notNull(),
  imageUrl: text('image_url').notNull(),
}, (table) => [uniqueIndex('menu_og_images_menu_unique').on(table.menuId)]);

export const users = pgTable('users', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  email: text('email').notNull(),
  nickname: text('nickname').notNull(),
  passwordHash: text('password_hash').notNull(),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  securityStamp: integer('security_stamp').notNull().default(0),
  withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex('users_email_unique').on(table.email)]);

export type UserRow = typeof users.$inferSelect;

export const userHanbiLikes = pgTable('user_hanbi_likes', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  userId: bigint('user_id', { mode: 'bigint' }).notNull(),
  hanbiId: bigint('hanbi_id', { mode: 'bigint' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('user_hanbi_likes_user_hanbi_unique').on(table.userId, table.hanbiId),
  index('user_hanbi_likes_user_id_index').on(table.userId, table.id),
]);
