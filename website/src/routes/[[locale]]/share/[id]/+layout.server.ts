import { error } from '@sveltejs/kit';
import { readFuiz } from '$lib/quiz/fuizFile';
import { getShared } from '$lib/server/library';
import type { IdlessFullFuizConfig } from '$lib/types';
import type { LayoutServerLoad } from './$types';

/** The start of the address, in case a chat took the full stop after it for a part of it */
const shareId = (typed: string) => typed.trim().slice(0, 36).toLowerCase();

export const load = (async ({ params, fetch }) => {
	const id = shareId(params.id);
	const stored = await getShared(fetch, id);

	if (!stored) {
		error(404, 'fuiz not found');
	}

	try {
		return { id, fuiz: readFuiz(stored) as IdlessFullFuizConfig };
	} catch {
		// shared before fuizzes were checked, and it would only break on the next page
		error(404, 'not a fuiz');
	}
}) satisfies LayoutServerLoad;
