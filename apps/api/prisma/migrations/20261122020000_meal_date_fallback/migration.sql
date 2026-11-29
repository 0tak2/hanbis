CREATE TYPE "MealDateBasis" AS ENUM ('CONTENT', 'SOURCE_METADATA', 'SCRAPED_AT');
ALTER TABLE "MenuPost"
  ALTER COLUMN "publishedAt" DROP NOT NULL,
  ADD COLUMN "mealDateBasis" "MealDateBasis";

-- Re-evaluate existing OCR with the content -> source metadata -> scrape date policy.
UPDATE "MenuPost" SET "mealDate" = NULL, "mealDateStatus" = 'PENDING', "mealDateEvidence" = NULL;
