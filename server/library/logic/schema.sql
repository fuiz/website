-- ============================================================================
-- Fuiz Library Database Schema
-- ============================================================================
--
-- DESIGN PHILOSOPHY
-- -----------------
-- Git is the Source of Truth:
--   - Submissions = Pull Requests (tracked in GitLab/GitHub)
--   - Reviews/Comments = PR comments
--   - Approvals = PR merges
--   - Version History = Git history
--
-- Database is a Read-Optimized Cache:
--   - Stores only published fuizzes for fast library queries
--   - Metadata extracted from TOML files
--   - Statistics tracked for sorting/ranking
--   - Webhooks keep it in sync with Git
--
-- PUBLISHING FLOW
-- ---------------
-- 1. User creates fuiz in app
-- 2. User clicks "Publish" and authenticates with GitLab/GitHub
-- 3. App creates PR with TOML + images to upstream repo
-- 4. Maintainer reviews and merges PR
-- 5. Webhook triggers sync script:
--    - Fetches processed config from R2
--    - Downloads images from Git, uploads to Corkboard
--    - Generates thumbnail
--    - Inserts into fuizzes table
-- 6. Fuiz appears in public library
--
-- UPDATE FLOW
-- -----------
-- Same as publish, but preserves play_count and view_count
--
-- REPOSITORY STRUCTURE
-- --------------------
-- Each fuiz is stored in a directory named by its id, inside grouping directories
-- (see src/lib/libraryPaths.ts):
--   community/{uuid1}/
--     config.toml
--     abc123def456.png
--   generated/{source}/{uuid2}/
--     config.toml
--     image1hash.webp
--
-- ============================================================================

-- ============================================================================
-- PUBLISHED FUIZZES
-- ============================================================================
-- The public library of approved fuizzes
--
-- Indexes:
--   - language: Filter by language
--   - published_at DESC: Recent additions
--   - played_count DESC: Popular fuizzes
--   - updated_at DESC: Recently updated
--
-- Rows hold only small text and numbers: images, thumbnails included, live in
-- blob storage, so scans and full-text search stay cheap.
-- ============================================================================
CREATE TABLE IF NOT EXISTS "fuizzes" (
    "id" text NOT NULL,                          -- Fuiz ID (same as directory name in Git)
    "storage_id" text NOT NULL,                  -- R2 bucket key for raw TOML content
    "path" text DEFAULT NULL,                    -- directory in Git, e.g. community/{id}

    -- Metadata
    "title" text NOT NULL,
    "author" text NOT NULL,
    "language" text NOT NULL,
    "subjects" text DEFAULT NULL,                -- JSON array: ["math", "science"]
    "grades" text DEFAULT NULL,                  -- JSON array: ["K-2", "3-5"]
    "keywords" text DEFAULT NULL,                -- JSON array: ["educational", "interactive"]
    "slides_count" integer NOT NULL,
    "thumbnail_file" text DEFAULT NULL,          -- image in blob storage at library/{id}/{thumbnail_file}
    "thumbnail_alt" text DEFAULT NULL,
    "license" text DEFAULT NULL,                 -- license of the fuiz itself, e.g. "CC BY-SA 4.0"
    "generated" integer NOT NULL DEFAULT 0,      -- 1: generated from open sources

    -- Git reference (for updates/rollbacks)
    "git_commit_sha" text DEFAULT NULL,
    "git_tree_sha" text DEFAULT NULL,            -- tree id of its directory: unchanged means nothing to sync
    "seen_in_sync" text DEFAULT NULL,            -- the last full sync that found it in Git

    -- Statistics
    "played_count" integer NOT NULL DEFAULT 0,
    "view_count" integer NOT NULL DEFAULT 0,

    -- Timestamps
    "published_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE(storage_id)
);

CREATE INDEX IF NOT EXISTS "fuizzes_language" ON "fuizzes" ("language");
CREATE INDEX IF NOT EXISTS "fuizzes_published" ON "fuizzes" ("published_at" DESC);
CREATE INDEX IF NOT EXISTS "fuizzes_played" ON "fuizzes" ("played_count" DESC);
CREATE INDEX IF NOT EXISTS "fuizzes_updated" ON "fuizzes" ("updated_at" DESC);

-- ============================================================================
-- FULL-TEXT SEARCH
-- ============================================================================
-- An FTS5 index over the searchable text of fuizzes, kept in step by triggers.
-- It stores no copy of the text (content=fuizzes), only the index. Accents are
-- ignored, so "ecole" finds "école". Rebuild it with:
--   INSERT INTO fuizzes_fts(fuizzes_fts) VALUES ('rebuild');
-- ============================================================================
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

-- Only for the indexed columns: marking a fuiz as seen or counting a play leaves the index alone
CREATE TRIGGER IF NOT EXISTS "fuizzes_fts_update" AFTER UPDATE OF title, author, keywords, subjects, thumbnail_alt ON "fuizzes" BEGIN
    INSERT INTO fuizzes_fts (fuizzes_fts, rowid, title, author, keywords, subjects, thumbnail_alt)
    VALUES ('delete', old.rowid, old.title, old.author, old.keywords, old.subjects, old.thumbnail_alt);
    INSERT INTO fuizzes_fts (rowid, title, author, keywords, subjects, thumbnail_alt)
    VALUES (new.rowid, new.title, new.author, new.keywords, new.subjects, new.thumbnail_alt);
END;

-- ============================================================================
-- SYNC QUEUE
-- ============================================================================
-- Fuizzes waiting to be synced from Git. Webhooks and full syncs only add rows
-- here and return; the queue is worked through in time-boxed batches
-- (POST /api/library/sync-queue), so no single request has to sync the whole
-- library. One row per fuiz directory: queuing it again replaces the pending entry.
--
--   commit_sha NULL: look up the latest commit when syncing
--   tree_sha: the directory's tree id when known; the fuiz is skipped if it already has it
--   force = 1: re-process even if the commit is unchanged
-- ============================================================================
CREATE TABLE IF NOT EXISTS "sync_queue" (
    "path" text NOT NULL,                        -- fuiz directory in Git, e.g. community/{id}
    "commit_sha" text DEFAULT NULL,
    "commit_date" TIMESTAMP DEFAULT NULL,
    "tree_sha" text DEFAULT NULL,
    "force" integer NOT NULL DEFAULT 0,
    "attempts" integer NOT NULL DEFAULT 0,
    "last_error" text DEFAULT NULL,
    "queued_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (path)
);

CREATE INDEX IF NOT EXISTS "sync_queue_next" ON "sync_queue" ("attempts", "queued_at");

-- ============================================================================
-- FULL SYNC PAGES
-- ============================================================================
-- The listing pages of each full sync (src/lib/scripts/syncTasks.ts). A page
-- registers the pages it leads to before it is marked done, so once none is
-- left undone the whole repository was listed, and the fuizzes that full sync
-- didn't find can be checked for deletion.
-- ============================================================================
CREATE TABLE IF NOT EXISTS "full_sync_pages" (
    "sync_id" text NOT NULL,
    "page" text NOT NULL,                        -- directory and page number, e.g. generated/math#2
    "done" integer NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (sync_id, page)
);
