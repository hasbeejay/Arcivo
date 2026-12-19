-- Full-text search, trigram fuzzy search, collections and query indexes.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Generated tsvector columns keep search in sync without application writes.
ALTER TABLE "resources" ADD COLUMN "search_vector" tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce("title", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("description", '')), 'B') ||
    setweight(to_tsvector('english', coalesce("ai_summary", '')), 'B') ||
    setweight(to_tsvector('english', coalesce("url", '')), 'C')
  ) STORED;

ALTER TABLE "notes" ADD COLUMN "search_vector" tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce("title", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("content_markdown", '')), 'B')
  ) STORED;

-- Full-text indexes (ranked search).
CREATE INDEX "resources_search_vector_idx" ON "resources" USING GIN ("search_vector");
CREATE INDEX "notes_search_vector_idx" ON "notes" USING GIN ("search_vector");

-- Trigram indexes (typo tolerant / partial word matching).
CREATE INDEX "resources_title_trgm_idx" ON "resources" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "resources_description_trgm_idx" ON "resources" USING GIN ("description" gin_trgm_ops);
CREATE INDEX "resources_url_trgm_idx" ON "resources" USING GIN ("url" gin_trgm_ops);
CREATE INDEX "tags_name_trgm_idx" ON "tags" USING GIN ("name" gin_trgm_ops);
CREATE INDEX "notes_title_trgm_idx" ON "notes" USING GIN ("title" gin_trgm_ops);

-- Query planner indexes for the explorer filters.
CREATE INDEX "resources_user_created_idx" ON "resources" ("user_id", "created_at" DESC);
CREATE INDEX "resources_user_folder_idx" ON "resources" ("user_id", "folder_id");
CREATE INDEX "resources_user_type_idx" ON "resources" ("user_id", "resource_type");
CREATE INDEX "resources_user_favorite_idx" ON "resources" ("user_id", "is_favorite");
CREATE INDEX "resources_user_archived_idx" ON "resources" ("user_id", "is_archived");
CREATE INDEX "notes_user_updated_idx" ON "notes" ("user_id", "updated_at" DESC);
CREATE INDEX "tags_user_idx" ON "tags" ("user_id");
CREATE INDEX "folders_user_idx" ON "folders" ("user_id");

-- Collections: curated, ordered groups of resources.
CREATE TABLE "collections" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT NOT NULL DEFAULT '#96B49E',
    "icon" TEXT NOT NULL DEFAULT 'layers',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "collection_items" (
    "collection_id" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collection_items_pkey" PRIMARY KEY ("collection_id", "resource_id")
);

CREATE UNIQUE INDEX "collections_user_id_name_key" ON "collections" ("user_id", "name");
CREATE INDEX "collections_user_id_idx" ON "collections" ("user_id");
CREATE INDEX "collection_items_resource_id_idx" ON "collection_items" ("resource_id");

ALTER TABLE "collections"
  ADD CONSTRAINT "collections_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "collection_items"
  ADD CONSTRAINT "collection_items_collection_id_fkey"
  FOREIGN KEY ("collection_id") REFERENCES "collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "collection_items"
  ADD CONSTRAINT "collection_items_resource_id_fkey"
  FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;
