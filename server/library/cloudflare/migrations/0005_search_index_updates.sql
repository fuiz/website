-- Updates the search index only when searchable text changes. A full sync marks every fuiz as
-- seen, which until now also rewrote its entry in the index.
--
--   bunx wrangler d1 migrations apply fuiz --remote

DROP TRIGGER IF EXISTS "fuizzes_fts_update";

-- Only for the indexed columns: marking a fuiz as seen or counting a play leaves the index alone
CREATE TRIGGER IF NOT EXISTS "fuizzes_fts_update" AFTER UPDATE OF title, author, keywords, subjects, thumbnail_alt ON "fuizzes" BEGIN
    INSERT INTO fuizzes_fts (fuizzes_fts, rowid, title, author, keywords, subjects, thumbnail_alt)
    VALUES ('delete', old.rowid, old.title, old.author, old.keywords, old.subjects, old.thumbnail_alt);
    INSERT INTO fuizzes_fts (rowid, title, author, keywords, subjects, thumbnail_alt)
    VALUES (new.rowid, new.title, new.author, new.keywords, new.subjects, new.thumbnail_alt);
END;
