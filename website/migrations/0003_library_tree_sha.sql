-- Each fuiz records the Git tree id of its directory, a hash of everything in it, so a
-- full sync only fetches the fuizzes whose directory changed. A moved fuiz keeps its
-- tree id, so a move only updates its path.
--
--   bunx wrangler d1 migrations apply fuiz --remote

ALTER TABLE "fuizzes" ADD COLUMN "git_tree_sha" text DEFAULT NULL;
ALTER TABLE "sync_queue" ADD COLUMN "tree_sha" text DEFAULT NULL;
