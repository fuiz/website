import { Database } from 'bun:sqlite';
import { beforeEach, describe, expect, it } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FilesystemBlobStorage } from '../src/lib/blob/filesystem';
import { SQLiteDatabase } from '../src/lib/db/sqlite';
import { type BaseGitClient, RateLimitError, type TreeEntry } from '../src/lib/git/base';
import { DatabaseSyncQueue, drainSyncQueue } from '../src/lib/scripts/syncQueue';
import {
	type FuizTask,
	type FuizzesTask,
	type ListTask,
	MAX_PUSHED_FUIZZES,
	pushTasks,
	runTask,
	type SyncDeps
} from '../src/lib/scripts/syncTasks';

const schema = await Bun.file(`${import.meta.dir}/../../server/library/logic/schema.sql`).text();

const A = '0b6f3c2e-1d4a-4f6b-9c1e-2a3b4c5d6e7f';
const B = 'f9ca26f6-32e9-59c9-b835-77478e8aee86';
const C = '4926f2a3-5dce-51ad-aa85-5bc555cddf92';

const config = (title: string) => `author = "Someone"
language = "en"
subjects = ["Math"]

[config]
title = "${title}"
slides = []
`;

/** A repository in memory: directory listings with tree ids, and file contents */
class FakeGit {
	trees: Record<string, TreeEntry[]> = {};
	files: Record<string, string> = {};
	/** Paths read, to check what a sync fetched */
	reads: string[] = [];
	/** Paths read together */
	batches: string[][] = [];
	/** Throws a rate limit on the next request when set */
	rateLimit = false;
	pageSize = 100;

	private limited() {
		if (this.rateLimit) throw new RateLimitError(42, 'test');
	}
	async listDirectoryPage(path: string, page: number) {
		this.limited();
		const all = this.trees[path] ?? [];
		const start = (page - 1) * this.pageSize;
		return {
			directories: all.slice(start, start + this.pageSize),
			more: start + this.pageSize < all.length
		};
	}
	async getFileContent(path: string) {
		this.limited();
		this.reads.push(path);
		return path in this.files ? new TextEncoder().encode(this.files[path]) : null;
	}
	async getTextFiles(paths: string[]) {
		this.limited();
		this.batches.push(paths);
		return new Map(paths.filter((p) => p in this.files).map((p) => [p, this.files[p]]));
	}
	async getBranchHead() {
		return { sha: 'head', date: new Date('2026-01-01') };
	}
	async getFileCommitInfo() {
		return { sha: 'head', firstCommitDate: new Date(), lastCommitDate: new Date() };
	}
}

let git: FakeGit;
let deps: SyncDeps;
let db: SQLiteDatabase;
let library: string;

/** What the library has on a quiz */
const stored = async (id: string) =>
	new Database(library)
		.query<{ title: string; thumbnail_file: string | null }, string>(
			'SELECT title, thumbnail_file FROM fuizzes WHERE id = ?'
		)
		.get(id);

beforeEach(() => {
	const dir = mkdtempSync(join(tmpdir(), 'fuiz-sync-'));
	library = join(dir, 'test.db');
	new Database(library).exec(schema);
	db = new SQLiteDatabase(library);
	git = new FakeGit();
	deps = {
		client: git as unknown as BaseGitClient,
		bucket: new FilesystemBlobStorage(join(dir, 'storage')),
		database: db
	};
});

const list = (path = '', page = 1): ListTask => ({
	kind: 'list',
	path,
	page,
	commit_sha: 'head',
	commit_date: '2026-01-01T00:00:00.000Z',
	force: false,
	sync_id: 'sync-1'
});

const fuiz = (path: string, fields: Partial<FuizTask> = {}): FuizTask => ({
	kind: 'fuiz',
	path,
	commit_sha: 'head',
	commit_date: '2026-01-01T00:00:00.000Z',
	tree_sha: null,
	force: false,
	...fields
});

const fuizzes = (...tasks: FuizTask[]): FuizzesTask => ({
	kind: 'fuizzes',
	commit_sha: 'head',
	fuizzes: tasks
});

/** Syncs a fuiz into the library as it is in `git` */
async function synced(path: string, tree: string) {
	git.files[`${path}/config.toml`] = config(path);
	await runTask(fuiz(path, { tree_sha: tree }), deps);
}

describe('list tasks', () => {
	it('queues grouping directories and changed fuizzes, and skips unchanged ones', async () => {
		await synced(`community/${A}`, 'tree-a');
		git.trees[''] = [
			{ path: 'community', sha: 'g1' },
			{ path: '.gitlab', sha: 'g2' }
		];
		git.trees.community = [
			{ path: `community/${A}`, sha: 'tree-a' },
			{ path: `community/${B}`, sha: 'tree-b' }
		];

		const root = await runTask(list(), deps);
		expect(root.next).toEqual([list('community')]);

		// the last page of the listing also starts the sweep
		const community = await runTask(list('community'), deps);
		expect(community.next).toEqual([
			fuizzes(fuiz(`community/${B}`, { tree_sha: 'tree-b', sync_id: 'sync-1' })),
			{ kind: 'sweep', sync_id: 'sync-1' }
		]);
	});

	it('records a moved fuiz without fetching it', async () => {
		await synced(A, 'tree-a');
		git.reads = [];
		git.trees.generated = [{ path: `generated/${A}`, sha: 'tree-a' }];

		expect((await runTask(list('generated'), deps)).next).toEqual([
			{ kind: 'sweep', sync_id: 'sync-1' }
		]);
		expect((await db.getExistingStats(A))?.path).toBe(`generated/${A}`);
		expect(git.reads).toEqual([]);
	});

	it('lists a long directory a page at a time', async () => {
		git.pageSize = 1;
		git.trees.community = [
			{ path: `community/${A}`, sha: 'tree-a' },
			{ path: `community/${B}`, sha: 'tree-b' }
		];
		const first = await runTask(list('community'), deps);
		expect(first.next[0]).toEqual(list('community', 2));
		const second = await runTask(list('community', 2), deps);
		expect(second.next).toEqual([
			fuizzes(fuiz(`community/${B}`, { tree_sha: 'tree-b', sync_id: 'sync-1' })),
			{ kind: 'sweep', sync_id: 'sync-1' }
		]);
	});

	it('queues everything when forced', async () => {
		await synced(`community/${A}`, 'tree-a');
		git.trees.community = [{ path: `community/${A}`, sha: 'tree-a' }];
		const { next } = await runTask({ ...list('community'), force: true }, deps);
		expect(next[0]).toEqual(
			fuizzes(fuiz(`community/${A}`, { tree_sha: 'tree-a', force: true, sync_id: 'sync-1' }))
		);
	});
});

describe('sweep', () => {
	it('waits for every page of the listing, however often a page runs', async () => {
		git.trees[''] = [
			{ path: 'a', sha: 'g1' },
			{ path: 'b', sha: 'g2' }
		];
		const sweeps = async (task: ListTask) =>
			(await runTask(task, deps)).next.filter((t) => t.kind === 'sweep').length;
		expect(await sweeps(list())).toBe(0);
		expect(await sweeps(list('a'))).toBe(0);
		// a repeated page doesn't finish the listing early
		expect(await sweeps(list('a'))).toBe(0);
		expect(await sweeps(list())).toBe(0);
		expect(await sweeps(list('b'))).toBe(1);
	});

	it('checks the fuizzes the full sync did not find, deleting only the ones gone', async () => {
		await synced(`community/${A}`, 'tree-a');
		await synced(`community/${B}`, 'tree-b');
		await synced(`community/${C}`, 'tree-c');
		// B was deleted from Git; C is still there, but the listing (wrongly) missed it
		delete git.files[`community/${B}/config.toml`];
		git.trees.community = [{ path: `community/${A}`, sha: 'tree-a' }];

		const { next } = await runTask(list('community'), deps);
		const sweep = next.find((t) => t.kind === 'sweep');
		if (!sweep) throw new Error('no sweep');
		const checks = (await runTask(sweep, deps)).next as FuizTask[];
		expect(checks.map((t) => t.path).sort()).toEqual([`community/${B}`, `community/${C}`].sort());

		for (const check of checks) await runTask(check, deps);
		expect(await db.getExistingStats(A)).not.toBeNull();
		expect(await db.getExistingStats(B)).toBeNull();
		expect(await db.getExistingStats(C)).not.toBeNull();
	});
});

describe('fuiz tasks', () => {
	it('syncs a fuiz and records its tree id', async () => {
		await synced(`community/${A}`, 'tree-a');
		const stored = await db.getExistingStats(A);
		expect(stored?.path).toBe(`community/${A}`);
		expect(stored?.git_tree_sha).toBe('tree-a');
	});

	it('skips a fuiz whose tree id is unchanged', async () => {
		await synced(`community/${A}`, 'tree-a');
		git.reads = [];
		const { outcome } = await runTask(fuiz(`community/${A}`, { tree_sha: 'tree-a' }), deps);
		expect(outcome).toBe('unchanged');
		expect(git.reads).toEqual([]);
	});

	it('does not bring back an older version when an older task runs late', async () => {
		const path = `community/${A}`;
		await synced(path, 'old-tree');
		git.files[`${path}/config.toml`] = config('Fixed');
		const newer = { commit_sha: 'fix', commit_date: '2026-01-02T00:00:00.000Z' };
		await runTask(fuiz(path, { ...newer, force: true }), deps);

		const refs: (string | undefined)[] = [];
		git.getFileContent = async (_: string, ref?: string) => {
			refs.push(ref);
			return new TextEncoder().encode(config(ref === 'head' ? 'Old' : 'Fixed'));
		};
		await runTask(fuiz(path, { tree_sha: 'old-tree-2' }), deps);
		expect(refs).toEqual([undefined]);
		expect((await stored(A))?.title).toBe('Fixed');
	});

	it('keeps a fuiz that moved within the same push, and deletes one that is gone', async () => {
		await synced(`community/${A}`, 'tree-a');
		await synced(`community/${C}`, 'tree-c');
		delete git.files[`community/${A}/config.toml`];
		delete git.files[`community/${C}/config.toml`];

		const moved = await runTask(
			fuiz(`community/${A}`, { force: true, same_id: [`generated/math/${A}`] }),
			deps
		);
		expect(moved.outcome).toBe('unchanged');
		expect(await db.getExistingStats(A)).not.toBeNull();

		const gone = await runTask(fuiz(`community/${C}`, { force: true }), deps);
		expect(gone.outcome).toBe('deleted');
		expect(await db.getExistingStats(C)).toBeNull();
	});
});

describe('fuizzes tasks', () => {
	const [a, b, c] = [A, B, C].map((id) => `generated/x/${id}`);
	const three = () =>
		fuizzes(fuiz(a, { tree_sha: 'ta' }), fuiz(b, { tree_sha: 'tb' }), fuiz(c, { tree_sha: 'tc' }));

	beforeEach(() => {
		for (const path of [a, b, c]) git.files[`${path}/config.toml`] = config(path);
	});

	it('reads the configs in one request', async () => {
		expect((await runTask(three(), deps)).next).toEqual([]);
		expect(git.batches).toHaveLength(1);
		expect(git.reads).toEqual([]);
		for (const id of [A, B, C]) expect((await stored(id))?.title).toBe(`generated/x/${id}`);
	});

	it('reads each config on its own when that fails, and deletes a fuiz that is gone', async () => {
		await runTask(three(), deps);
		delete git.files[`${b}/config.toml`];
		git.getTextFiles = async () => {
			throw new Error('query refused');
		};
		const again = three();
		for (const task of again.fuizzes) task.force = true;
		expect((await runTask(again, deps)).next).toEqual([]);
		expect(git.reads.sort()).toEqual([a, b, c].map((p) => `${p}/config.toml`).sort());
		expect(await db.getExistingStats(A)).not.toBeNull();
		expect(await db.getExistingStats(B)).toBeNull();
	});

	it('returns a fuiz that fails as a task of its own', async () => {
		git.files[`${b}/config.toml`] = 'not = = toml';
		const { next } = await runTask(three(), deps);
		expect(next).toEqual([fuiz(b, { tree_sha: 'tb' })]);
		expect(await db.getExistingStats(C)).not.toBeNull();
	});

	it('passes on a rate limit, and skips the fuizzes already synced when retried', async () => {
		await runTask(fuiz(a, { tree_sha: 'ta' }), deps);
		git.rateLimit = true;
		await expect(runTask(three(), deps)).rejects.toBeInstanceOf(RateLimitError);
		git.rateLimit = false;
		git.files[`${a}/config.toml`] = config('must not be read');
		await runTask(three(), deps);
		expect((await stored(A))?.title).toBe(a);
		expect(await db.getExistingStats(C)).not.toBeNull();
	});

	it('does not use the config read when a newer version was synced already', async () => {
		const newer = { commit_sha: 'fix', commit_date: '2026-01-02T00:00:00.000Z' };
		git.files[`${a}/config.toml`] = config('Fixed');
		await runTask(fuiz(a, { ...newer, force: true }), deps);
		git.getTextFiles = async (paths) => new Map(paths.map((p) => [p, config('Old')]));
		await runTask(fuizzes(fuiz(a, { tree_sha: 'ta' })), deps);
		expect((await stored(A))?.title).toBe('Fixed');
	});

	it('waits in the sync table as single fuizzes', async () => {
		await new DatabaseSyncQueue(db, deps.bucket, () => {}).send([three()]);
		expect((await db.nextQueuedSyncs(10)).map((q) => q.path).sort()).toEqual([a, b, c].sort());
	});
});

describe('images', () => {
	const path = `generated/x/${A}`;
	const withImage = (file: string) =>
		config('Pictures').replace('[config]', `cover = { url = "${file}", alt = "A" }\n[config]`);
	const readsOnSecondSync = async (file: string, contents: string) => {
		git.files[`${path}/config.toml`] = withImage(file);
		git.files[`${path}/${file}`] = contents;
		await runTask(fuiz(path, { force: true }), deps);
		expect(git.reads).toContain(`${path}/${file}`);
		git.reads = [];
		await runTask(fuiz(path, { force: true }), deps);
		expect((await stored(A))?.thumbnail_file).toBe(file);
		return git.reads.includes(`${path}/${file}`);
	};

	it('are kept when named by their contents, and read again otherwise', async () => {
		const sha1 = new Bun.CryptoHasher('sha1').update('picture').digest('hex');
		expect(await readsOnSecondSync(`${sha1}.webp`, 'picture')).toBe(false);
		expect(await readsOnSecondSync(`${'0'.repeat(40)}.webp`, 'picture')).toBe(true);
		expect(await readsOnSecondSync('photo.webp', 'picture')).toBe(true);
	});
});

describe('push tasks', () => {
	const commit = (timestamp: string, added: string[], removed: string[] = []) => ({
		timestamp,
		added,
		modified: [],
		removed
	});

	it('dates each fuiz by the newest commit that touched it, and pairs a move', () => {
		const commits = [
			commit('2026-01-01T00:00:00Z', [`community/${A}/config.toml`, `community/${B}/config.toml`]),
			commit(
				'2026-01-02T00:00:00Z',
				[`generated/x/${B}/config.toml`],
				[`community/${B}/config.toml`]
			)
		];
		const paths = commits.flatMap((c) => [...c.added, ...c.removed]);
		const push = { commit_sha: 'after', force: true };
		expect(pushTasks([...paths, 'README.md'], 'after', commits)).toEqual([
			fuiz(`community/${A}`, { ...push, commit_date: '2026-01-01T00:00:00Z', same_id: [] }),
			fuiz(`community/${B}`, {
				...push,
				commit_date: '2026-01-02T00:00:00Z',
				same_id: [`generated/x/${B}`]
			}),
			fuiz(`generated/x/${B}`, {
				...push,
				commit_date: '2026-01-02T00:00:00Z',
				same_id: [`community/${B}`]
			})
		]);
		expect(pushTasks(['README.md'], 'after', [])).toEqual([]);
	});

	it('starts one full sync for a push of many fuizzes', () => {
		const paths = Array.from(
			{ length: MAX_PUSHED_FUIZZES + 1 },
			() => `generated/x/${crypto.randomUUID()}/config.toml`
		);
		const tasks = pushTasks(paths, 'after', [commit('2026-01-02T00:00:00Z', paths)]);
		expect(tasks).toMatchObject([
			{ kind: 'list', path: '', commit_sha: 'after', commit_date: '2026-01-02T00:00:00Z' }
		]);
	});
});

describe('draining the sync table', () => {
	it('stops at a rate limit without counting it as a failure', async () => {
		git.files[`community/${A}/config.toml`] = config('A');
		await db.enqueueSync([
			{ path: `community/${A}`, commit_sha: 'head', commit_date: null, tree_sha: 't', force: false }
		]);
		git.rateLimit = true;
		const result = await drainSyncQueue(deps.bucket, db, { client: deps.client, seconds: 5 });
		expect(result.rateLimited).toBe(42);
		expect(result.failed).toEqual([]);
		expect((await db.nextQueuedSyncs(1))[0].attempts).toBe(0);

		git.rateLimit = false;
		const after = await drainSyncQueue(deps.bucket, db, { client: deps.client, seconds: 5 });
		expect(after.synced).toBe(1);
		expect(after.pending).toBe(0);
	});
});
