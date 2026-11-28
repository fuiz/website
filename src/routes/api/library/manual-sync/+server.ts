/**
 * Manual sync endpoint
 * Starts a full sync of the library from the Git repository
 * Protected by GIT_WEBHOOK_SECRET
 */

import { error, json } from '@sveltejs/kit';
import { requireSyncSecret } from '$lib/scripts/syncAuth';
import { botGitClient } from '$lib/scripts/syncLibrary';
import { fullSyncTask } from '$lib/scripts/syncTasks';
import type { RequestHandler } from './$types';

/**
 * POST /api/library/manual-sync
 *
 * Queues a full sync and returns at once. It lists the repository through the queue and
 * syncs only the fuizzes whose directory changed. On Cloudflare the queue runs it; elsewhere
 * the server's sync worker or POST /api/library/sync-queue works through it
 * (`bun scripts/sync-library.ts <site> --full` starts it and waits for it).
 *
 * Authentication: Pass GIT_WEBHOOK_SECRET in Authorization header as Bearer token
 *
 * Add `?force=true` to re-process unchanged fuizzes too, e.g. after a change to how
 * fuizzes are stored.
 *
 * Example:
 * curl -X POST https://fuiz.org/api/library/manual-sync \
 *   -H "Authorization: Bearer YOUR_GIT_WEBHOOK_SECRET"
 */
export const POST: RequestHandler = async ({ request, locals, url }) => {
	requireSyncSecret(request);

	if (!locals.syncQueue) {
		console.error('Missing sync queue configuration');
		error(500, 'Server configuration error');
	}

	try {
		const force = url.searchParams.get('force') === 'true';
		await locals.syncQueue.send([await fullSyncTask(botGitClient(), force)]);
		console.log('Manual full sync started');

		return json({ success: true, queue: locals.syncQueue.kind });
	} catch (err) {
		console.error('Manual sync error:', err);

		return json({ success: false, message: 'Sync failed', error: String(err) }, { status: 500 });
	}
};
