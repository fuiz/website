/**
 * GitLab webhook handler
 * Queues the fuizzes a push to the default branch touched, answers at once,
 * and starts syncing them in the background
 */

import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { fuizDirectories, fuizIdOf } from '$lib/libraryPaths';
import { inBackground, timingSafeEqualString } from '$lib/scripts/syncAuth';
import { botGitClient } from '$lib/scripts/syncLibrary';
import { drainSyncQueue } from '$lib/scripts/syncQueue';
import { fullSyncTask } from '$lib/scripts/syncTasks';
import type { RequestHandler } from './$types';

/** GitLab's compare API stops listing files around here; a bigger push gets a full sync */
const COMPARE_FILE_LIMIT = 1000;

/** The "before" of a push that created the branch */
const NO_COMMIT = /^0+$/;

/**
 * GitLab webhook payload types
 */
interface GitLabPushEvent {
	object_kind: 'push';
	ref: string; // e.g., 'refs/heads/main'
	before: string; // commit SHA before the push
	after: string; // commit SHA
	/** All commits in the push; `commits` lists at most 20 of them */
	total_commits_count: number;
	commits: Array<{
		id: string;
		timestamp: string; // ISO 8601 timestamp
		added: string[];
		modified: string[];
		removed: string[];
	}>;
	project: {
		id: number;
		name: string;
		path_with_namespace: string;
	};
}

/** Every path the push changed: from the payload when it lists every commit, else by comparing */
async function changedPaths(payload: GitLabPushEvent): Promise<string[] | 'too many'> {
	const listed = payload.commits.flatMap((c) => [...c.added, ...c.modified, ...c.removed]);
	if (payload.total_commits_count <= payload.commits.length || NO_COMMIT.test(payload.before)) {
		return listed;
	}
	const paths = await botGitClient().changedPaths(payload.before, payload.after);
	return paths.length >= COMPARE_FILE_LIMIT ? 'too many' : paths;
}

export const POST: RequestHandler = async ({ request, locals, platform }) => {
	// Verify webhook secret
	const token = request.headers.get('X-Gitlab-Token');

	if (!token || !env.GIT_WEBHOOK_SECRET) {
		console.error('Missing webhook secret configuration');
		error(401, 'Unauthorized');
	}

	if (!timingSafeEqualString(token, env.GIT_WEBHOOK_SECRET)) {
		console.error('Invalid webhook secret');
		error(401, 'Unauthorized');
	}

	const { database, blobStorage, syncQueue } = locals;
	if (!database || !blobStorage || !syncQueue) {
		console.error('Missing blob storage or database configuration');
		error(500, 'Server configuration error');
	}

	try {
		const payload = (await request.json()) as GitLabPushEvent;

		console.log('Received webhook event:', {
			kind: payload.object_kind,
			ref: payload.ref
		});

		// Only process push events
		if (payload.object_kind !== 'push') {
			return json({ message: 'Not a push event, ignoring' });
		}

		// Only process pushes to the default branch
		const defaultBranch = env.GIT_DEFAULT_BRANCH || 'main';
		const targetRef = `refs/heads/${defaultBranch}`;

		if (payload.ref !== targetRef) {
			return json({
				message: `Push to non-default branch (${payload.ref}), ignoring`
			});
		}

		const paths = await changedPaths(payload);
		let queued: number | 'full sync';
		if (paths === 'too many') {
			await syncQueue.send([await fullSyncTask(botGitClient())]);
			queued = 'full sync';
			console.log('Large push: started a full sync');
		} else {
			const directories = fuizDirectories(paths);
			if (directories.length === 0) {
				return json({ message: 'No fuiz directories were modified' });
			}
			// Synced as of the pushed commit, dated by the newest commit that touched each one
			const date = (directory: string) =>
				payload.commits.findLast((c) =>
					[...c.added, ...c.modified, ...c.removed].some((p) => p.startsWith(`${directory}/`))
				)?.timestamp ??
				payload.commits.at(-1)?.timestamp ??
				new Date().toISOString();
			await syncQueue.send(
				directories.map((path) => ({
					kind: 'fuiz',
					path,
					commit_sha: payload.after,
					commit_date: date(path),
					tree_sha: null,
					force: true,
					same_id: directories.filter((d) => d !== path && fuizIdOf(d) === fuizIdOf(path))
				}))
			);
			queued = directories.length;
			console.log('Queued fuiz directories:', directories);
		}

		// A Cloudflare Queue runs the tasks itself. Without one, start on the table queue after
		// answering, since GitLab gives up on a webhook after about 10 seconds; the rest is
		// synced by the server's sync worker or POST /api/library/sync-queue.
		if (syncQueue.kind === 'database') {
			inBackground(platform, drainSyncQueue(blobStorage, database, { seconds: 25 }));
		}

		return json({ success: true, message: `Queued ${queued}`, queued });
	} catch (err) {
		console.error('Webhook processing error:', err);

		// Return 200 to prevent retries
		return json({
			success: false,
			message: 'Webhook processing failed',
			error: String(err)
		});
	}
};
