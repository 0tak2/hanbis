CREATE TABLE "user_hanbi_likes" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" bigint NOT NULL,
	"hanbi_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "user_hanbi_likes_user_hanbi_unique" ON "user_hanbi_likes" USING btree ("user_id","hanbi_id");--> statement-breakpoint
CREATE INDEX "user_hanbi_likes_user_id_index" ON "user_hanbi_likes" USING btree ("user_id","id");