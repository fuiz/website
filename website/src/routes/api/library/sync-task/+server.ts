/**
 * Runs one library sync task, for the Cloudflare Queue consumer (worker/index.ts)
 * Protected by GIT_WEBHOOK_SECRET
 */

import { error, json } from '@sveltejs/kit';
import { RateLimitError } from '$lib/git/base';
import { requireSyncSecret } from '$lib/scripts/syncAuth';
import { botGitClient } from '$lib/scripts/syncLibrary';
import { runTask, type SyncTask } from '$lib/scripts/syncTasks';
import type { RequestHandler } from './$types';

/**
 * POST /api/library/sync-task with a SyncTask as the body
 *
 * Runs the task and sends the tasks it gives rise to to the queue. Answers 429 with
 * Retry-After when GitLab rate limited it, so the queue retries it after that pause, and
 * 500 when it failed otherwise.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	requireSyncSecret(request);

	const { database, blobStorage, syncQueue } = locals;
	if (!database || !blobStorage || !syncQueue) {
		console.error('Missing database, blob storage or sync queue configuration');
		error(500, 'Server configuration error');
	}

	const task = (await request.json()) as SyncTask;
	try {
		const { outcome, next } = await runTask(task, {
			client: botGitClient(),
			bucket: blobStorage,
			database
		});
		await syncQueue.send(next);
		return json({ outcome, queued: next.length });
	} catch (err) {
		if (err instanceof RateLimitError) {
			return json(
				{ error: err.message },
				{ status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } }
			);
		}
		console.error(
			`Sync task failed (${task.kind} ${'path' in task ? task.path : 'sync_id' in task ? task.sync_id : task.fuizzes[0]?.path}):`,
			err
		);
		return json({ error: String(err) }, { status: 500 });
	}
};
