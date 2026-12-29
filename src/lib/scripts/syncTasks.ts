/**
 * The units of work of a library sync, small enough for any one request:
 *
 *  - `fuiz`: sync the fuiz in one directory
 *  - `list`: read one page of a directory in the repository, and queue what it holds that
 *    changed: fuizzes whose tree id differs from the one synced, and grouping directories
 *    to list in turn. A fuiz that only moved has its path updated on the spot.
 *  - `sweep`: once a full sync listed the whole repository, check the fuizzes it didn't find
 *
 * A full sync is a single `list` task for the repository root at its latest commit; it
 * spreads through the queue from there, and only changed fuizzes are fetched.
 *
 * Every fuiz a full sync finds is marked as seen by it. Its listing pages are recorded as
 * they are discovered, each before the page that found it is marked done, so the page that
 * leaves none undone knows the listing is complete, however the queue ordered, retried or
 * repeated pages; it queues the sweep. The sweep deletes nothing itself: it queues an
 * ordinary sync of each fuiz not seen, at the latest commit, which deletes the fuiz only if
 * its directory no longer has a config.
 */

import type { BaseBlobStorage } from '$lib/blob/base';
import type { BaseDatabase } from '$lib/db/base';
import type { BaseGitClient } from '$lib/git/base';
import { fuizDirectories, fuizIdOf, isFuizId } from '$lib/libraryPaths';
import { syncSingleFuiz } from './syncLibrary';

export type FuizTask = {
	kind: 'fuiz';
	/** The fuiz directory */
	path: string;
	/** Commit to sync from, or null to look up the latest one */
	commit_sha: string | null;
	commit_date: string | null;
	/** Tree id of the directory when known; a fuiz that already has it is skipped */
	tree_sha: string | null;
	/** Re-process even when unchanged */
	force: boolean;
	/**
	 * Other directories changed together with this one that hold a fuiz with the same id:
	 * when this one has no config any more, the fuiz moved there rather than was deleted
	 */
	same_id?: string[];
	/** The full sync it is part of, which then counts the fuiz as found */
	sync_id?: string;
};

export type ListTask = {
	kind: 'list';
	/** The directory to list ('' for the repository root) */
	path: string;
	/** Page of the listing, from 1 */
	page: number;
	/** The commit being synced, which every fuiz found is synced from */
	commit_sha: string;
	commit_date: string;
	force: boolean;
	/** Identifies the full sync */
	sync_id: string;
};

export type SweepTask = {
	kind: 'sweep';
	/** The full sync that listed the whole repository */
	sync_id: string;
};

export type SyncTask = FuizTask | ListTask | SweepTask;

export type SyncDeps = {
	client: BaseGitClient;
	bucket: BaseBlobStorage;
	database: BaseDatabase;
};

export type TaskOutcome = 'synced' | 'unchanged' | 'deleted' | 'listed' | 'swept';

/** The task that starts a full sync: the repository root at a commit */
const listRoot = (commitSha: string, commitDate: string, force = false): ListTask => ({
	kind: 'list',
	path: '',
	page: 1,
	commit_sha: commitSha,
	commit_date: commitDate,
	force,
	sync_id: crypto.randomUUID()
});

/** The task that starts a full sync at the latest commit */
export async function fullSyncTask(client: BaseGitClient, force = false): Promise<ListTask> {
	const head = await client.getBranchHead();
	return listRoot(head.sha, head.date.toISOString(), force);
}

export type PushedCommit = {
	timestamp: string; // ISO 8601
	added: string[];
	modified: string[];
	removed: string[];
};

/**
 * A push touching more fuizzes than this starts a full sync, which is a single task. GitLab
 * gives up on a webhook after about 10 seconds, and queuing thousands of fuizzes one by one
 * can take longer, losing the whole push.
 */
export const MAX_PUSHED_FUIZZES = 200;

/**
 * The tasks for a push: one per fuiz it touched, as of the pushed commit and dated by the
 * newest commit that touched it, or a full sync when there are many
 */
export function pushTasks(paths: string[], after: string, commits: PushedCommit[]): SyncTask[] {
	const directories = fuizDirectories(paths);
	const latest = commits.at(-1)?.timestamp ?? new Date().toISOString();
	if (directories.length > MAX_PUSHED_FUIZZES) return [listRoot(after, latest)];

	const dates = new Map<string, string>();
	for (const c of commits) {
		for (const directory of fuizDirectories([...c.added, ...c.modified, ...c.removed])) {
			dates.set(directory, c.timestamp);
		}
	}
	const sameId = Map.groupBy(directories, fuizIdOf);
	return directories.map((path) => ({
		kind: 'fuiz',
		path,
		commit_sha: after,
		commit_date: dates.get(path) ?? latest,
		tree_sha: null,
		force: true,
		same_id: (sameId.get(fuizIdOf(path)) ?? []).filter((d) => d !== path)
	}));
}

/** Runs one task; returns what it did and the tasks it gives rise to */
export async function runTask(
	task: SyncTask,
	deps: SyncDeps
): Promise<{ outcome: TaskOutcome; next: SyncTask[] }> {
	if (task.kind === 'list') return { outcome: 'listed', next: await listPage(task, deps) };
	if (task.kind === 'sweep') return { outcome: 'swept', next: await sweep(task, deps) };
	const outcome = await syncSingleFuiz(task.path, deps.client, deps.bucket, deps.database, {
		commitSha: task.commit_sha ?? undefined,
		commitDate: task.commit_date ? new Date(task.commit_date) : undefined,
		treeSha: task.tree_sha ?? undefined,
		force: task.force,
		otherDirectories: task.same_id,
		syncId: task.sync_id
	});
	return { outcome, next: [] };
}

async function listPage(task: ListTask, { client, database }: SyncDeps): Promise<SyncTask[]> {
	const { directories, more } = await client.listDirectoryPage(
		task.path,
		task.page,
		task.commit_sha
	);
	const pages: ListTask[] = [];
	if (more) pages.push({ ...task, page: task.page + 1 });

	const fuizzes = directories.filter((d) => isFuizId(fuizIdOf(d.path)));
	for (const group of directories) {
		if (!fuizzes.includes(group) && !fuizIdOf(group.path).startsWith('.')) {
			pages.push({ ...task, path: group.path, page: 1 });
		}
	}
	const next: SyncTask[] = [...pages];

	const ids = fuizzes.map((d) => fuizIdOf(d.path));
	await database.markSeen(ids, task.sync_id);
	const states = new Map((await database.getSyncStates(ids)).map((s) => [s.id, s]));
	for (const fuiz of fuizzes) {
		const state = states.get(fuizIdOf(fuiz.path));
		if (!task.force && state?.git_tree_sha === fuiz.sha) {
			if (state.path !== fuiz.path) await database.updatePath(state.id, fuiz.path);
			continue;
		}
		next.push({
			kind: 'fuiz',
			path: fuiz.path,
			commit_sha: task.commit_sha,
			commit_date: task.commit_date,
			tree_sha: fuiz.sha,
			force: task.force,
			sync_id: task.sync_id
		});
	}

	// the pages found are recorded before this one is done, so none is ever missed
	await database.addSyncPages(task.sync_id, [pageKey(task), ...pages.map(pageKey)]);
	const left = await database.finishSyncPage(task.sync_id, pageKey(task));
	if (left === 0) next.push({ kind: 'sweep', sync_id: task.sync_id });
	return next;
}

const pageKey = (task: ListTask) => `${task.path}#${task.page}`;

/** Queues a check of every fuiz the full sync didn't find, at the latest commit */
async function sweep(task: SweepTask, { database }: SyncDeps): Promise<SyncTask[]> {
	const unseen = await database.unseenFuizzes(task.sync_id);
	await database.clearSyncPages(task.sync_id);
	if (unseen.length) console.log(`Full sync ${task.sync_id}: checking ${unseen.length} not found`);
	return unseen.map((fuiz) => ({
		kind: 'fuiz',
		path: fuiz.path ?? fuiz.id,
		commit_sha: null,
		commit_date: null,
		tree_sha: null,
		force: false
	}));
}
