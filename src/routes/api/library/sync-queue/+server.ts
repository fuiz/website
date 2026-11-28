/**
 * Library sync queue
 * Protected by GIT_WEBHOOK_SECRET
 */

import { error, json } from '@sveltejs/kit';
import { requireSyncSecret } from '$lib/scripts/syncAuth';
import { drainSyncQueue } from '$lib/scripts/syncLibrary';
import type { RequestHandler } from './$types';

/**
 * GET /api/library/sync-queue
 *
 * How many fuizzes are waiting, and the ones that failed too often to retry.
 */
export const GET: RequestHandler = async ({ request, locals }) => {
	requireSyncSecret(request);
	if (!locals.database) error(500, 'Server configuration error');
	return json(await locals.database.syncQueueStatus());
};

/**
 * POST /api/library/sync-queue?seconds=20
 *
 * Syncs queued fuizzes for up to `seconds` (at most 25), then reports what it
 * did and how many are left. Call it again until `pending` is 0.
 */
export const POST: RequestHandler = async ({ request, locals, url }) => {
	requireSyncSecret(request);

	if (!locals.blobStorage || !locals.database) {
		console.error('Missing blob storage or database configuration');
		error(500, 'Server configuration error');
	}

	const seconds = Math.min(Math.max(Number(url.searchParams.get('seconds')) || 20, 1), 25);
	try {
		return json(await drainSyncQueue(locals.blobStorage, locals.database, { seconds }));
	} catch (err) {
		console.error('Sync queue error:', err);
		return json({ success: false, error: String(err) }, { status: 500 });
	}
};
