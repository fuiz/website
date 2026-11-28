/**
 * The units of work of a library sync, small enough for any one request:
 *
 *  - `fuiz`: sync the fuiz in one directory
 *  - `list`: read one page of a directory in the repository, and queue what it holds that
 *    changed: fuizzes whose tree id differs from the one synced, and grouping directories
 *    to list in turn. A fuiz that only moved has its path updated on the spot.
 *
 * A full sync is a single `list` task for the repository root at its latest commit; it
 * spreads through the queue from there, and only changed fuizzes are fetched.
 */

import type { BaseBlobStorage } from '$lib/blob/base';
import type { BaseDatabase } from '$lib/db/base';
import type { BaseGitClient } from '$lib/git/base';
import { fuizIdOf, isFuizId } from '$lib/libraryPaths';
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
};

export type SyncTask = FuizTask | ListTask;

export type SyncDeps = {
	client: BaseGitClient;
	bucket: BaseBlobStorage;
	database: BaseDatabase;
};

export type TaskOutcome = 'synced' | 'unchanged' | 'deleted' | 'listed';

/** The task that starts a full sync: the repository root at the latest commit */
export async function fullSyncTask(client: BaseGitClient, force = false): Promise<ListTask> {
	const head = await client.getBranchHead();
	return {
		kind: 'list',
		path: '',
		page: 1,
		commit_sha: head.sha,
		commit_date: head.date.toISOString(),
		force
	};
}

/** Runs one task; returns what it did and the tasks it gives rise to */
export async function runTask(
	task: SyncTask,
	deps: SyncDeps
): Promise<{ outcome: TaskOutcome; next: SyncTask[] }> {
	if (task.kind === 'list') return { outcome: 'listed', next: await listPage(task, deps) };
	const outcome = await syncSingleFuiz(task.path, deps.client, deps.bucket, deps.database, {
		commitSha: task.commit_sha ?? undefined,
		commitDate: task.commit_date ? new Date(task.commit_date) : undefined,
		treeSha: task.tree_sha ?? undefined,
		force: task.force,
		otherDirectories: task.same_id
	});
	return { outcome, next: [] };
}

async function listPage(task: ListTask, { client, database }: SyncDeps): Promise<SyncTask[]> {
	const { directories, more } = await client.listDirectoryPage(
		task.path,
		task.page,
		task.commit_sha
	);
	const next: SyncTask[] = [];
	if (more) next.push({ ...task, page: task.page + 1 });

	const fuizzes = directories.filter((d) => isFuizId(fuizIdOf(d.path)));
	for (const group of directories) {
		if (!fuizzes.includes(group) && !fuizIdOf(group.path).startsWith('.')) {
			next.push({ ...task, path: group.path, page: 1 });
		}
	}

	const states = new Map(
		(await database.getSyncStates(fuizzes.map((d) => fuizIdOf(d.path)))).map((s) => [s.id, s])
	);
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
			force: task.force
		});
	}
	return next;
}
