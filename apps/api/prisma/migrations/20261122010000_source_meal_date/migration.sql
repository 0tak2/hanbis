CREATE TYPE "MealDateStatus" AS ENUM ('PENDING', 'CONFIRMED', 'UNRESOLVED', 'CONFLICT');

ALTER TABLE "MenuPost"
  ALTER COLUMN "mealDate" DROP NOT NULL,
  ADD COLUMN "mealDateStatus" "MealDateStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "mealDateEvidence" JSONB,
  ADD COLUMN "expectedImageCount" INTEGER NOT NULL DEFAULT 0;

-- Publication dates are metadata, not evidence of the actual meal date.
-- Existing OCR is reused by the resolver; no downloads/inference need to be repeated.
UPDATE "MenuPost" p
SET "mealDate" = NULL,
    "expectedImageCount" = (SELECT count(*) FROM "MenuImage" i WHERE i."postId" = p.id);
