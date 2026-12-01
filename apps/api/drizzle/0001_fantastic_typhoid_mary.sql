CREATE TABLE "daily_menu_items" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"menu_id" bigint NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_menu_photos" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"menu_id" bigint NOT NULL,
	"position" integer NOT NULL,
	"url" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hanbi_business_days" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"hanbi_id" bigint NOT NULL,
	"day" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "menu_og_images" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"menu_id" bigint NOT NULL,
	"content_hash" text NOT NULL,
	"image_url" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hanbis" ADD COLUMN "business_days_known" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "daily_menu_items_menu_position_unique" ON "daily_menu_items" USING btree ("menu_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_menu_photos_menu_position_unique" ON "daily_menu_photos" USING btree ("menu_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "hanbi_business_days_hanbi_day_unique" ON "hanbi_business_days" USING btree ("hanbi_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "menu_og_images_menu_unique" ON "menu_og_images" USING btree ("menu_id");--> statement-breakpoint
-- Preserve child order, nullable business-day semantics, and valid OG cache entries.
INSERT INTO daily_menu_items (menu_id, position, name)
SELECT menu.id, (item.ordinality - 1)::integer, item.name
FROM daily_menus AS menu CROSS JOIN LATERAL unnest(menu.items) WITH ORDINALITY AS item(name, ordinality);
--> statement-breakpoint
INSERT INTO daily_menu_photos (menu_id, position, url)
SELECT menu.id, (photo.ordinality - 1)::integer, photo.url
FROM daily_menus AS menu CROSS JOIN LATERAL unnest(menu.photo_urls) WITH ORDINALITY AS photo(url, ordinality);
--> statement-breakpoint
INSERT INTO hanbi_business_days (hanbi_id, day)
SELECT hanbi.id, day FROM hanbis AS hanbi CROSS JOIN LATERAL unnest(hanbi.business_days) AS day;
--> statement-breakpoint
UPDATE hanbis SET business_days_known = business_days IS NOT NULL;
--> statement-breakpoint
INSERT INTO menu_og_images (menu_id, content_hash, image_url)
SELECT id, og_image_hash, og_image_url FROM daily_menus
WHERE og_image_hash IS NOT NULL AND og_image_url IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "daily_menus" DROP COLUMN "items";--> statement-breakpoint
ALTER TABLE "daily_menus" DROP COLUMN "photo_urls";--> statement-breakpoint
ALTER TABLE "daily_menus" DROP COLUMN "og_image_url";--> statement-breakpoint
ALTER TABLE "daily_menus" DROP COLUMN "og_image_hash";--> statement-breakpoint
ALTER TABLE "hanbis" DROP COLUMN "business_days";
