-- Fuizzes live in grouping directories in the library repository (community/{id},
-- generated/{source}/{id}), so each row records its directory, and the sync queue
-- is keyed by directory rather than id. See src/lib/libraryPaths.ts.
--
--   bunx wrangler d1 migrations apply fuiz --remote

ALTER TABLE "fuizzes" ADD COLUMN "path" text DEFAULT NULL;
UPDATE "fuizzes" SET "path" = "id";

ALTER TABLE "sync_queue" RENAME COLUMN "id" TO "path";
