-- Optional profile customization fields for existing and new accounts.
ALTER TABLE "users"
  ADD COLUMN "age" INTEGER,
  ADD COLUMN "occupation" TEXT,
  ADD COLUMN "bio" TEXT,
  ADD COLUMN "location" TEXT,
  ADD COLUMN "website" TEXT;

ALTER TABLE "users"
  ADD CONSTRAINT "users_age_range" CHECK ("age" IS NULL OR ("age" >= 13 AND "age" <= 120));
