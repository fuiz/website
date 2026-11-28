/**
 * Manual sync endpoint
 * Queues every fuiz in the Git repository for syncing
 * Protected by GIT_WEBHOOK_SECRET
 */

import { error, json } from '@sveltejs/kit';
import { requireSyncSecret } from '$lib/scripts/syncAuth';
import { botGitClient, enqueueFullSync } from '$lib/scripts/syncLibrary';
import type { RequestHandler } from './$types';

/**
 * POST /api/library/manual-sync
 *
 * Queues a full sync and returns at once. The queue is then worked through by
 * POST /api/library/sync-queue; `bun scripts/sync-library.ts <site> --full`
 * does both.
 *
 * Authentication: Pass GIT_WEBHOOK_SECRET in Authorization header as Bearer token
 *
 * Add `?force=true` to re-process fuizzes whose commit hasn't changed, e.g. after a
 * change to how fuizzes are stored.
 *
 * Example:
 * curl -X POST https://fuiz.org/api/library/manual-sync \
 *   -H "Authorization: Bearer YOUR_GIT_WEBHOOK_SECRET"
 */
export const POST: RequestHandler = async ({ request, locals, url }) => {
	requireSyncSecret(request);

	if (!locals.blobStorage || !locals.database) {
		console.error('Missing blob storage or database configuration');
		error(500, 'Server configuration error');
	}

	try {
		const force = url.searchParams.get('force') === 'true';
		const queued = await enqueueFullSync(botGitClient(), locals.database, force);
		console.log(`Manual full sync queued ${queued} fuizzes`);

		return json({ success: true, queued });
	} catch (err) {
		console.error('Manual sync error:', err);

		return json({ success: false, message: 'Sync failed', error: String(err) }, { status: 500 });
	}
};
