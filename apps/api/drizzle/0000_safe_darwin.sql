CREATE TABLE "daily_menus" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"hanbi_id" bigint NOT NULL,
	"meal_date" date NOT NULL,
	"items" text[] NOT NULL,
	"source_url" text NOT NULL,
	"published_at" timestamp with time zone,
	"photo_urls" text[] DEFAULT '{}' NOT NULL,
	"og_image_url" text,
	"og_image_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hanbis" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"latitude" double precision,
	"longitude" double precision,
	"business_days" integer[],
	"business_hours" text,
	"is_closed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "daily_menus_hanbi_date_unique" ON "daily_menus" USING btree ("hanbi_id","meal_date");