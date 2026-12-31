import { Database } from 'bun:sqlite';
import { beforeEach, describe, expect, it } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQLiteDatabase } from '../src/lib/db/sqlite';

const schema = await Bun.file(`${import.meta.dir}/../../server/library/logic/schema.sql`).text();

let db: SQLiteDatabase;

beforeEach(() => {
	const path = join(mkdtempSync(join(tmpdir(), 'fuiz-db-')), 'test.db');
	new Database(path).exec(schema);
	db = new SQLiteDatabase(path);
});

describe('sync queue', () => {
	it('keeps one entry per fuiz and retries failures after fresh entries', async () => {
		await db.enqueueSync([
			{ path: 'a', commit_sha: null, commit_date: null, tree_sha: null, force: false },
			{ path: 'b', commit_sha: 'sha1', commit_date: '2026-01-01', tree_sha: null, force: true }
		]);
		// entries are ordered by the millisecond they were queued
		await Bun.sleep(2);
		await db.enqueueSync([
			{ path: 'a', commit_sha: null, commit_date: null, tree_sha: null, force: true }
		]);
		expect((await db.syncQueueStatus()).pending).toBe(2);
		// queued again later, so "a" now comes after "b"
		expect((await db.nextQueuedSyncs(2)).map((q) => q.path)).toEqual(['b', 'a']);

		await db.failQueuedSync('b', 'rate limited');
		const next = await db.nextQueuedSyncs(2);
		expect(next.map((q) => q.path)).toEqual(['a', 'b']);
		expect(next[0].force).toBe(true);

		for (const item of await db.nextQueuedSyncs(2)) await db.finishQueuedSync(item);
		expect((await db.syncQueueStatus()).pending).toBe(0);
	});

	it('keeps an entry queued again while it was syncing', async () => {
		await db.enqueueSync([
			{ path: 'a', commit_sha: 'old', commit_date: null, tree_sha: null, force: false }
		]);
		const [item] = await db.nextQueuedSyncs(1);
		await Bun.sleep(2);
		await db.enqueueSync([
			{ path: 'a', commit_sha: 'new', commit_date: null, tree_sha: null, force: false }
		]);
		await db.finishQueuedSync(item);
		expect((await db.nextQueuedSyncs(1))[0].commit_sha).toBe('new');
	});

	it('tells whether a fuiz is queued from another directory', async () => {
		const id = '0b6f3c2e-1d4a-4f6b-9c1e-2a3b4c5d6e7f';
		await db.enqueueSync([
			{ path: id, commit_sha: null, commit_date: null, tree_sha: null, force: false },
			{ path: `community/${id}`, commit_sha: null, commit_date: null, tree_sha: null, force: false }
		]);
		expect(await db.isQueuedElsewhere(id, id)).toBe(true);
		expect(await db.isQueuedElsewhere(id, `community/${id}`)).toBe(true);
		expect(await db.isQueuedElsewhere(id, `generated/math/${id}`)).toBe(true);
		expect(await db.isQueuedElsewhere('another', 'another')).toBe(false);
	});

	it('gives up after repeated failures and reports them', async () => {
		await db.enqueueSync([
			{ path: 'a', commit_sha: null, commit_date: null, tree_sha: null, force: false }
		]);
		for (let i = 0; i < 5; i++) await db.failQueuedSync('a', `failure ${i}`);
		const status = await db.syncQueueStatus();
		expect(status.pending).toBe(0);
		expect(status.failed).toEqual([{ path: 'a', attempts: 5, last_error: 'failure 4' }]);
	});
});
