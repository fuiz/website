-- A full sync removes the fuizzes it didn't find: each fuiz records the last full sync that
-- found it, and the sync tracks its listing pages to know when the listing is complete.
--
--   bunx wrangler d1 migrations apply fuiz --remote

ALTER TABLE "fuizzes" ADD COLUMN "seen_in_sync" text DEFAULT NULL;

CREATE TABLE IF NOT EXISTS "full_sync_pages" (
    "sync_id" text NOT NULL,
    "page" text NOT NULL,
    "done" integer NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (sync_id, page)
);
