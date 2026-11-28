import { error } from '@sveltejs/kit';
import { fixPublish } from '$lib/serverOnlyUtils';
import type { IdlessFuizConfig, OnlineFuizMetadata } from '$lib/types';
import type { PageServerLoad } from './$types';

export const load = (async ({ params, locals }) => {
	const published = await locals.database?.getById(params.id);

	if (!published) {
		error(404, 'fuiz was not found');
	}

	const fuiz = fixPublish(published);

	const raw = await locals.blobStorage?.get(params.id);
	// Images are links to /api/library/image (or inline base64 for fuizzes synced
	// before images were stored separately)
	const onlineFuiz = raw
		? (JSON.parse(raw) as { config: IdlessFuizConfig } & OnlineFuizMetadata)
		: undefined;

	if (!onlineFuiz) {
		error(500, 'fuiz file not found');
	}

	return {
		fuiz,
		config: onlineFuiz.config,
		sources: onlineFuiz.sources ?? [],
		license: onlineFuiz.license ?? fuiz.license ?? undefined
	};
}) satisfies PageServerLoad;
