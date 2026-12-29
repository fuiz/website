import { error } from '@sveltejs/kit';
import { introduceQuestions } from '$lib/canonicalize';
import { fixPublish } from '$lib/serverOnlyUtils';
import type { IdlessFuizConfig, OnlineFuizMetadata, Source } from '$lib/types';
import type { PageServerLoad } from './$types';

export type FuizDetails = {
	config: IdlessFuizConfig;
	sources: Source[];
	license: string | undefined;
};

export const load = (async ({ params, locals, isDataRequest }) => {
	const published = await locals.database?.getById(params.id);

	if (!published) {
		error(404, 'fuiz was not found');
	}

	const fuiz = fixPublish(published);

	const details = (async (): Promise<FuizDetails | null> => {
		const raw = await locals.blobStorage?.get(params.id);
		// Images are links to /api/library/image (or inline base64 for fuizzes synced
		// before images were stored separately)
		let onlineFuiz: ({ config: IdlessFuizConfig } & OnlineFuizMetadata) | undefined;
		try {
			onlineFuiz = raw ? JSON.parse(raw) : undefined;
		} catch (cause) {
			console.error('Unreadable fuiz file', params.id, cause);
		}
		// listed, but the file is missing or damaged: the page says so
		if (!onlineFuiz?.config) return null;

		return {
			config: fuiz.generated ? introduceQuestions(onlineFuiz.config) : onlineFuiz.config,
			sources: onlineFuiz.sources ?? [],
			license: onlineFuiz.license ?? fuiz.license ?? undefined
		};
	})();

	return {
		fuiz,
		preview: fuiz.thumbnail
			? { src: fuiz.thumbnail, alt: fuiz.thumbnail_alt ?? fuiz.title }
			: undefined,
		// Opened from within the app, the page shows the fuiz's details from the database at
		// once and its questions as they arrive. A full page load waits for everything, so
		// the questions are in the HTML.
		details: isDataRequest ? details : await details
	};
}) satisfies PageServerLoad;
