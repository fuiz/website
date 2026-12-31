import { Database } from 'bun:sqlite';
import { beforeEach, describe, expect, it } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FuizInsertData } from '../src/lib/db/base';
import { ftsQuery } from '../src/lib/db/search';
import { SQLiteDatabase } from '../src/lib/db/sqlite';
import { subjectNamed } from '../src/lib/subjectStyle';

const schema = await Bun.file(`${import.meta.dir}/../src/schema.sql`).text();

function fuiz(id: string, fields: Partial<FuizInsertData> = {}): FuizInsertData {
	return {
		id,
		storage_id: id,
		path: id,
		title: id,
		author: 'Someone',
		language: 'en',
		subjects: null,
		grades: null,
		keywords: null,
		slides_count: 5,
		thumbnail_file: null,
		thumbnail_alt: null,
		license: null,
		generated: false,
		git_commit_sha: null,
		git_tree_sha: null,
		played_count: 0,
		view_count: 0,
		published_at: '2026-01-01T00:00:00.000Z',
		updated_at: '2026-01-01T00:00:00.000Z',
		...fields
	};
}

let db: SQLiteDatabase;

beforeEach(() => {
	const path = join(mkdtempSync(join(tmpdir(), 'fuiz-db-')), 'test.db');
	new Database(path).exec(schema);
	db = new SQLiteDatabase(path);
});

const ids = async (term: string, filters = {}, limit = 24, offset = 0) =>
	(await db.search(term, filters, limit, offset)).results.map((r) => r.id);

describe('a new library', () => {
	it('gets its tables once, and keeps what is in them', async () => {
		const path = join(mkdtempSync(join(tmpdir(), 'fuiz-db-')), 'new.db');
		const fresh = new SQLiteDatabase(path);
		fresh.createTables(schema);
		await fresh.upsertFuiz(fuiz('first', { title: 'World History' }));
		const again = new SQLiteDatabase(path);
		again.createTables(schema);
		expect((await again.search('history', {}, 24, 0)).results.map((r) => r.id)).toEqual(['first']);
	});
});

describe('ftsQuery', () => {
	it('requires every word and lets the last one be a prefix', () => {
		expect(ftsQuery('roman hist')).toBe('"roman" AND "hist"*');
	});

	it('leaves no FTS syntax through', () => {
		expect(ftsQuery('title:x OR "y" NEAR(z)')).toBe(
			'"title" AND "x" AND "OR" AND "y" AND "NEAR" AND "z"*'
		);
		expect(ftsQuery('*** ---')).toBeNull();
	});
});

describe('library search', () => {
	it('ranks title matches above keyword matches', async () => {
		await db.upsertFuiz(fuiz('keyword', { keywords: '["history"]' }));
		await db.upsertFuiz(fuiz('title', { title: 'World History' }));
		await db.upsertFuiz(fuiz('other', { title: 'Fractions' }));
		expect(await ids('history')).toEqual(['title', 'keyword']);
	});

	it('matches whole words and prefixes, not inside words', async () => {
		await db.upsertFuiz(fuiz('art', { title: 'Modern art' }));
		await db.upsertFuiz(fuiz('party', { title: 'Party games' }));
		expect(await ids('art')).toEqual(['art']);
		expect(await ids('par')).toEqual(['party']);
	});

	it('ignores accents', async () => {
		await db.upsertFuiz(fuiz('ecole', { title: "L'école primaire", language: 'fr' }));
		expect(await ids('ecole')).toEqual(['ecole']);
		expect(await ids('École')).toEqual(['ecole']);
	});

	it('finds something close when nothing matches as typed', async () => {
		await db.upsertFuiz(fuiz('volcano', { title: 'Volcano facts', keywords: '["lava"]' }));
		await db.upsertFuiz(fuiz('dinosaur', { title: 'The last dinosaurs' }));
		await db.upsertFuiz(fuiz('nature', { title: 'Naturwissenschaften', language: 'de' }));
		for (const [typed, found] of [
			['volcanoes', 'volcano'],
			['dinosuar', 'dinosaur'],
			['wissenschaft', 'nature'],
			['volcano quiz', 'volcano'],
			['quiz about dinosaurs', 'dinosaur']
		]) {
			const page = await db.search(typed, {}, 24);
			expect(page.results.map((r) => r.id)).toEqual([found]);
			expect(page.close).toBe(true);
		}
		expect((await db.search('volcano', {}, 24)).close).toBe(false);
		expect((await db.search('volcanoes', { languages: ['de'] }, 24)).total).toBe(0);
		expect((await db.search('zebra', {}, 24)).total).toBe(0);
	});

	it('finds words in languages written without spaces', async () => {
		await db.upsertFuiz(fuiz('china', { title: '中国历史小测验', language: 'zh-cn' }));
		expect(await ids('历史')).toEqual(['china']);
		expect(await ids('中国 历史')).toEqual(['china']);
		expect(await ids('地理')).toEqual([]);
	});

	it('finds a subject and authors along with titles written without spaces', async () => {
		await db.upsertFuiz(fuiz('sci', { title: '植物', subjects: '["Science"]', language: 'zh-cn' }));
		await db.upsertFuiz(fuiz('title', { title: '小学科学', language: 'zh-cn', generated: true }));
		expect(await ids('科学', { named: 'Science' })).toEqual(['title', 'sci']);
	});

	it('finds something close to a phrase written without spaces', async () => {
		await db.upsertFuiz(fuiz('planets', { title: '太阳系的行星', language: 'zh-cn' }));
		await db.upsertFuiz(fuiz('animals', { title: '动物测验', language: 'zh-cn' }));
		const page = await db.search('太阳系测验', {}, 24);
		expect(page.results.map((r) => r.id)).toEqual(['planets']);
		expect(page.close).toBe(true);
		expect(await ids('恐龙时代')).toEqual([]);
	});

	it('takes ss and ß for the same', async () => {
		await db.upsertFuiz(fuiz('ball', { title: 'Fußball', language: 'de' }));
		expect(await ids('fussball')).toEqual(['ball']);
		expect(await ids('Fußball')).toEqual(['ball']);
	});

	it('does not list everything for a search without letters', async () => {
		await db.upsertFuiz(fuiz('plain'));
		await db.upsertFuiz(fuiz('party', { title: 'Party 🎉' }));
		expect(await ids('???')).toEqual([]);
		expect(await ids('🎉')).toEqual(['party']);
	});

	it('also finds a subject by its name in the site language', async () => {
		expect(subjectNamed('geschichte ', 'de')).toBe('History');
		expect(subjectNamed('histoire', 'de')).toBeUndefined();
		await db.upsertFuiz(fuiz('rome', { title: 'Römische Kaiser', subjects: '["History"]' }));
		await db.upsertFuiz(fuiz('named', { title: 'Geschichte Algeriens' }));
		expect((await ids('Geschichte', { named: 'History' })).toSorted()).toEqual(['named', 'rome']);
	});

	it('filters by language, subject and grade together with the term', async () => {
		await db.upsertFuiz(fuiz('en', { title: 'Rivers', subjects: '["Geography"]' }));
		await db.upsertFuiz(fuiz('de', { title: 'Rivers', language: 'de', subjects: '["Geography"]' }));
		await db.upsertFuiz(fuiz('math', { title: 'Rivers', subjects: '["Math"]' }));
		expect(await ids('rivers', { languages: ['en'], subjects: ['Geography'] })).toEqual(['en']);
		expect(await ids('', { languages: ['de'] })).toEqual(['de']);
	});

	it('lists the newest first without a term, a page at a time, with the total', async () => {
		for (let i = 0; i < 30; i++) {
			await db.upsertFuiz(
				fuiz(`q${String(i).padStart(2, '0')}`, {
					published_at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString()
				})
			);
		}
		const first = await db.search('', {}, 24, 0);
		expect(first.total).toBe(30);
		expect(first.results[0].id).toBe('q29');
		expect(first.results).toHaveLength(24);
		expect(await ids('', {}, 24, 24)).toEqual(['q05', 'q04', 'q03', 'q02', 'q01', 'q00']);
	});

	it('lists community fuizzes before generated ones when browsing', async () => {
		await db.upsertFuiz(fuiz('old-community', { published_at: '2025-01-01T00:00:00.000Z' }));
		await db.upsertFuiz(fuiz('new-generated', { generated: true }));
		expect(await ids('')).toEqual(['old-community', 'new-generated']);
	});

	it('filters to community fuizzes', async () => {
		await db.upsertFuiz(fuiz('community'));
		await db.upsertFuiz(fuiz('generated', { generated: true }));
		expect(await ids('', { community: true })).toEqual(['community']);
	});

	it('counts fuizzes per subject under the filters', async () => {
		await db.upsertFuiz(fuiz('a', { subjects: '["Science","Math"]' }));
		await db.upsertFuiz(fuiz('b', { subjects: '["Science"]' }));
		await db.upsertFuiz(fuiz('c', { subjects: '["Science"]', language: 'de' }));
		await db.upsertFuiz(fuiz('d'));
		expect(await db.subjectCounts({ languages: ['en'] })).toEqual([
			{ subject: 'Science', count: 2 },
			{ subject: 'Math', count: 1 }
		]);
	});

	it('keeps the index in step when a fuiz is replaced or deleted', async () => {
		await db.upsertFuiz(fuiz('a', { title: 'Volcanoes' }));
		await db.upsertFuiz(fuiz('a', { title: 'Glaciers', played_count: 3 }));
		expect(await ids('volcanoes')).toEqual([]);
		expect(await ids('glaciers')).toEqual(['a']);
		expect((await db.getById('a'))?.played_count).toBe(3);
		await db.deleteFuiz('a');
		expect(await ids('glaciers')).toEqual([]);
	});

	it('returns the new fields', async () => {
		await db.upsertFuiz(
			fuiz('a', { license: 'CC BY-SA 4.0', generated: true, thumbnail_file: 'abc.webp' })
		);
		const row = await db.getById('a');
		expect(row).toMatchObject({
			license: 'CC BY-SA 4.0',
			generated: 1,
			thumbnail_file: 'abc.webp'
		});
	});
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

describe('Arabic', () => {
	const search = async (title: string, term: string) => {
		await db.upsertFuiz(fuiz('ar', { title, language: 'ar' }));
		await db.upsertFuiz(fuiz('other', { title: 'كرة القدم', language: 'ar' }));
		return ids(term);
	};

	it('finds titles with vowel marks typed without them, and the other way round', async () => {
		expect(await search('مَدْرَسَةُ العُلُومِ', 'مدرسة العلوم')).toEqual(['ar']);
		expect(await search('مدرسة العلوم', 'مَدْرَسَة')).toEqual(['ar']);
	});

	it('finds words typed with another form of a letter', async () => {
		expect(await search('أسئلة إسلامية', 'اسئله')).toEqual(['ar']);
	});

	it('finds what a Persian keyboard types', async () => {
		expect(await search('كيمياء', 'کیمیاء')).toEqual(['ar']);
	});

	it('comes close without the article', async () => {
		expect(await search('تاريخ الجزائر', 'التاريخ')).toEqual(['ar']);
		expect((await db.search('التاريخ', {}, 24)).close).toBe(true);
	});

	it('still finds authors and subjects, title matches first', async () => {
		await db.upsertFuiz(fuiz('author', { author: 'علوم', published_at: '2026-05-01' }));
		await db.upsertFuiz(fuiz('title', { title: 'عُلوم', language: 'ar', generated: true }));
		expect(await ids('علوم')).toEqual(['title', 'author']);
		await db.upsertFuiz(fuiz('sci', { subjects: '["Science"]' }));
		expect(await ids('العلوم', { named: 'Science' })).toContain('sci');
	});
});
