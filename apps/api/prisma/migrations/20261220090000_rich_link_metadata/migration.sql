-- Rich universal link metadata: music resources, source site, author and media duration.

ALTER TYPE "ResourceType" ADD VALUE IF NOT EXISTS 'MUSIC';

ALTER TABLE "resources"
  ADD COLUMN "site_name" TEXT,
  ADD COLUMN "author" TEXT,
  ADD COLUMN "duration_minutes" INTEGER;
