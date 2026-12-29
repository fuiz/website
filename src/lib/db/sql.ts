/**
 * The library queries, shared by the SQLite-compatible databases (D1 and
 * bun:sqlite). Each adapter only supplies how to run a statement.
 */

import type { PublishedFuizDB } from '$lib/types';
import {
	BaseDatabase,
	type FuizExistingStats,
	type FuizInsertData,
	type FuizSyncState,
	MAX_SYNC_ATTEMPTS,
	type QueuedSync,
	type SearchFilters,
	type SearchPage,
	type SyncQueueStatus
} from './base';
import {
	buildSearchQuery,
	buildSubjectCountQuery,
	FUIZ_COLUMNS,
	type Statement,
	searchMatches
} from './search';

const INSERT_COLUMNS = [
	'id',
	'storage_id',
	'path',
	'title',
	'author',
	'language',
	'subjects',
	'grades',
	'keywords',
	'slides_count',
	'thumbnail_file',
	'thumbnail_alt',
	'license',
	'generated',
	'git_commit_sha',
	'git_tree_sha',
	'played_count',
	'view_count',
	'published_at',
	'updated_at'
] as const satisfies readonly (keyof FuizInsertData)[];

// An upsert rather than DELETE then INSERT: one statement, so a failure leaves
// the previous version in place, and the row keeps its rowid for the FTS index
const UPSERT = `INSERT INTO fuizzes (${INSERT_COLUMNS.join(', ')})
	VALUES (${INSERT_COLUMNS.map(() => '?').join(', ')})
	ON CONFLICT (id) DO UPDATE SET ${INSERT_COLUMNS.filter((c) => c !== 'id')
		.map((c) => `${c} = excluded.${c}`)
		.join(', ')}`;

const ENQUEUE = `INSERT INTO sync_queue (path, commit_sha, commit_date, tree_sha, force, attempts, last_error, queued_at)
	VALUES (?, ?, ?, ?, ?, 0, NULL, ?)
	ON CONFLICT (path) DO UPDATE SET commit_sha = excluded.commit_sha, commit_date = excluded.commit_date,
		tree_sha = excluded.tree_sha,
		force = MAX(sync_queue.force, excluded.force), attempts = 0, last_error = NULL, queued_at = excluded.queued_at`;

/** Statements per batch when queuing many fuizzes at once */
const BATCH_SIZE = 50;

/** Ids per `IN (...)` list, under D1's limit of 100 bound parameters per statement */
const PARAMS = 90;

export abstract class SqlDatabase extends BaseDatabase {
	protected abstract all<T>(statement: Statement): Promise<T[]>;
	protected abstract first<T>(statement: Statement): Promise<T | null>;
	protected abstract run(statement: Statement): Promise<void>;
	/** Runs the statements in one transaction */
	protected abstract batch(statements: Statement[]): Promise<void>;

	async tableExists(): Promise<boolean> {
		try {
			return (await this.all({ sql: 'PRAGMA table_info(fuizzes)', params: [] })).length > 0;
		} catch {
			return false;
		}
	}

	async getById(id: string): Promise<PublishedFuizDB | null> {
		return this.first<PublishedFuizDB>({
			sql: `SELECT ${FUIZ_COLUMNS.join(', ')} FROM fuizzes WHERE id = ?`,
			params: [id]
		});
	}

	async search(
		term: string,
		filters: SearchFilters,
		limit: number,
		offset = 0
	): Promise<SearchPage> {
		const matches = term.trim() ? searchMatches(term, filters.named) : [undefined];
		for (const match of matches) {
			const { page, count } = buildSearchQuery(match?.by ?? null, filters, limit, offset);
			const [results, total] = await Promise.all([
				this.all<PublishedFuizDB>(page),
				this.first<{ n: number }>(count)
			]);
			if (total?.n) return { results, total: total.n, close: match?.close ?? false };
		}
		return { results: [], total: 0, close: false };
	}

	async subjectCounts(filters: SearchFilters): Promise<{ subject: string; count: number }[]> {
		return this.all<{ subject: string; count: number }>(buildSubjectCountQuery(filters));
	}

	async getDistinctLanguages(): Promise<string[]> {
		const rows = await this.all<{ language: string }>({
			sql: "SELECT DISTINCT language FROM fuizzes WHERE language IS NOT NULL AND language <> '' ORDER BY language",
			params: []
		});
		return rows.map((r) => r.language);
	}

	async getExistingStats(id: string): Promise<FuizExistingStats | null> {
		return this.first<FuizExistingStats>({
			sql: 'SELECT id, path, played_count, view_count, published_at, updated_at, git_commit_sha, git_tree_sha FROM fuizzes WHERE id = ?',
			params: [id]
		});
	}

	async upsertFuiz(data: FuizInsertData): Promise<void> {
		await this.run({
			sql: UPSERT,
			params: INSERT_COLUMNS.map((c) => {
				const value = data[c];
				if (typeof value === 'boolean') return value ? 1 : 0;
				return value;
			})
		});
	}

	async deleteFuiz(id: string): Promise<void> {
		await this.run({ sql: 'DELETE FROM fuizzes WHERE id = ?', params: [id] });
	}

	async enqueueSync(items: Omit<QueuedSync, 'attempts' | 'queued_at'>[]): Promise<void> {
		const queuedAt = new Date().toISOString();
		for (let i = 0; i < items.length; i += BATCH_SIZE) {
			await this.batch(
				items.slice(i, i + BATCH_SIZE).map((item) => ({
					sql: ENQUEUE,
					params: [
						item.path,
						item.commit_sha,
						item.commit_date,
						item.tree_sha,
						item.force ? 1 : 0,
						queuedAt
					]
				}))
			);
		}
	}

	async nextQueuedSyncs(limit: number): Promise<QueuedSync[]> {
		const rows = await this.all<Omit<QueuedSync, 'force'> & { force: number }>({
			sql: `SELECT path, commit_sha, commit_date, tree_sha, force, attempts, queued_at FROM sync_queue
				WHERE attempts < ? ORDER BY attempts, queued_at LIMIT ?`,
			params: [MAX_SYNC_ATTEMPTS, limit]
		});
		return rows.map((r) => ({ ...r, force: r.force === 1 }));
	}

	async finishQueuedSync(item: QueuedSync): Promise<void> {
		await this.run({
			sql: 'DELETE FROM sync_queue WHERE path = ? AND queued_at = ?',
			params: [item.path, item.queued_at]
		});
	}

	async failQueuedSync(path: string, error: string): Promise<void> {
		await this.run({
			sql: 'UPDATE sync_queue SET attempts = attempts + 1, last_error = ? WHERE path = ?',
			params: [error.slice(0, 1000), path]
		});
	}

	async getSyncStates(ids: string[]): Promise<FuizSyncState[]> {
		const states: FuizSyncState[] = [];
		for (let i = 0; i < ids.length; i += PARAMS) {
			const chunk = ids.slice(i, i + PARAMS);
			states.push(
				...(await this.all<FuizSyncState>({
					sql: `SELECT id, path, git_tree_sha FROM fuizzes WHERE id IN (${chunk.map(() => '?').join(', ')})`,
					params: chunk
				}))
			);
		}
		return states;
	}

	async updatePath(id: string, path: string): Promise<void> {
		await this.run({ sql: 'UPDATE fuizzes SET path = ? WHERE id = ?', params: [path, id] });
	}

	async markSeen(ids: string[], syncId: string): Promise<void> {
		for (let i = 0; i < ids.length; i += PARAMS) {
			const chunk = ids.slice(i, i + PARAMS);
			await this.run({
				sql: `UPDATE fuizzes SET seen_in_sync = ? WHERE id IN (${chunk.map(() => '?').join(', ')})`,
				params: [syncId, ...chunk]
			});
		}
	}

	async unseenFuizzes(syncId: string): Promise<{ id: string; path: string | null }[]> {
		return this.all({
			sql: 'SELECT id, path FROM fuizzes WHERE seen_in_sync IS NULL OR seen_in_sync <> ?',
			params: [syncId]
		});
	}

	async addSyncPages(syncId: string, pages: string[]): Promise<void> {
		if (pages.length === 0) return;
		await this.batch(
			pages.map((page) => ({
				sql: 'INSERT OR IGNORE INTO full_sync_pages (sync_id, page) VALUES (?, ?)',
				params: [syncId, page]
			}))
		);
	}

	async finishSyncPage(syncId: string, page: string): Promise<number> {
		await this.run({
			sql: 'UPDATE full_sync_pages SET done = 1 WHERE sync_id = ? AND page = ?',
			params: [syncId, page]
		});
		const left = await this.first<{ n: number }>({
			sql: 'SELECT COUNT(*) AS n FROM full_sync_pages WHERE sync_id = ? AND done = 0',
			params: [syncId]
		});
		return left?.n ?? 0;
	}

	async clearSyncPages(syncId: string): Promise<void> {
		await this.run({
			sql: "DELETE FROM full_sync_pages WHERE sync_id = ? OR created_at < datetime('now', '-1 day')",
			params: [syncId]
		});
	}

	async isQueuedElsewhere(id: string, path: string): Promise<boolean> {
		const row = await this.first<{ n: number }>({
			sql: `SELECT 1 AS n FROM sync_queue WHERE path <> ? AND (path = ? OR path LIKE ? ESCAPE '\\') LIMIT 1`,
			params: [path, id, `%/${id.replace(/[\\%_]/g, '\\$&')}`]
		});
		return row !== null;
	}

	async syncQueueStatus(): Promise<SyncQueueStatus> {
		const [pending, failed] = await Promise.all([
			this.first<{ n: number }>({
				sql: 'SELECT COUNT(*) AS n FROM sync_queue WHERE attempts < ?',
				params: [MAX_SYNC_ATTEMPTS]
			}),
			this.all<SyncQueueStatus['failed'][number]>({
				sql: 'SELECT path, attempts, last_error FROM sync_queue WHERE attempts >= ? ORDER BY queued_at LIMIT 100',
				params: [MAX_SYNC_ATTEMPTS]
			})
		]);
		return { pending: pending?.n ?? 0, failed };
	}
}
