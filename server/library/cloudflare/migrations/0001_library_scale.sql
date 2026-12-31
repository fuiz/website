-- Moves thumbnails out of the fuizzes table, adds license and generated columns,
-- full-text search and the sync queue. For databases created from an older
-- src/schema.sql; new databases get all of this from src/schema.sql itself.
--
--   bunx wrangler d1 migrations apply fuiz --remote
--
-- Thumbnails are regenerated into blob storage by a forced full sync afterwards
-- (bun scripts/sync-library.ts <site> --full --force); until then, tiles show
-- the fallback image.

ALTER TABLE "fuizzes" DROP COLUMN "thumbnail";
ALTER TABLE "fuizzes" ADD COLUMN "thumbnail_file" text DEFAULT NULL;
ALTER TABLE "fuizzes" ADD COLUMN "license" text DEFAULT NULL;
ALTER TABLE "fuizzes" ADD COLUMN "generated" integer NOT NULL DEFAULT 0;

CREATE VIRTUAL TABLE IF NOT EXISTS "fuizzes_fts" USING fts5(
    title, author, keywords, subjects, thumbnail_alt,
    content = 'fuizzes',
    tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS "fuizzes_fts_insert" AFTER INSERT ON "fuizzes" BEGIN
    INSERT INTO fuizzes_fts (rowid, title, author, keywords, subjects, thumbnail_alt)
    VALUES (new.rowid, new.title, new.author, new.keywords, new.subjects, new.thumbnail_alt);
END;

CREATE TRIGGER IF NOT EXISTS "fuizzes_fts_delete" AFTER DELETE ON "fuizzes" BEGIN
    INSERT INTO fuizzes_fts (fuizzes_fts, rowid, title, author, keywords, subjects, thumbnail_alt)
    VALUES ('delete', old.rowid, old.title, old.author, old.keywords, old.subjects, old.thumbnail_alt);
END;

CREATE TRIGGER IF NOT EXISTS "fuizzes_fts_update" AFTER UPDATE ON "fuizzes" BEGIN
    INSERT INTO fuizzes_fts (fuizzes_fts, rowid, title, author, keywords, subjects, thumbnail_alt)
    VALUES ('delete', old.rowid, old.title, old.author, old.keywords, old.subjects, old.thumbnail_alt);
    INSERT INTO fuizzes_fts (rowid, title, author, keywords, subjects, thumbnail_alt)
    VALUES (new.rowid, new.title, new.author, new.keywords, new.subjects, new.thumbnail_alt);
END;

INSERT INTO fuizzes_fts (fuizzes_fts) VALUES ('rebuild');

CREATE TABLE IF NOT EXISTS "sync_queue" (
    "id" text NOT NULL,
    "commit_sha" text DEFAULT NULL,
    "commit_date" TIMESTAMP DEFAULT NULL,
    "force" integer NOT NULL DEFAULT 0,
    "attempts" integer NOT NULL DEFAULT 0,
    "last_error" text DEFAULT NULL,
    "queued_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS "sync_queue_next" ON "sync_queue" ("attempts", "queued_at");
