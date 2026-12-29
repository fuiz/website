import { error } from '@sveltejs/kit';
import { readFuiz } from '$lib/fuizFile';
import type { IdlessFullFuizConfig } from '$lib/types';
import type { PageServerLoad } from './$types';

/** What share links are made with; the store refuses some other keys outright */
const SHARE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The start of the address, in case a chat took the full stop after it for a part of it */
const shareId = (typed: string) => typed.trim().slice(0, 36).toLowerCase();

export const load = (async ({ params, locals }) => {
	if (!locals.shareStore) {
		error(503, 'Share functionality is not configured');
	}

	const id = shareId(params.id);
	const stored = SHARE_ID.test(id) ? await locals.shareStore.get<unknown>(id, 'json') : null;

	if (!stored) {
		error(404, 'fuiz not found');
	}

	try {
		return { id, fuiz: readFuiz(stored) as IdlessFullFuizConfig };
	} catch {
		// shared before fuizzes were checked, and it would only break on the next page
		error(404, 'not a fuiz');
	}
}) satisfies PageServerLoad;
