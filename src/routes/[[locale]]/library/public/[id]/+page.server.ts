import { error } from '@sveltejs/kit';
import { fixPublish } from '$lib/serverOnlyUtils';
import type { PageServerLoad } from './$types';
import { readDetails } from './readDetails';

const MOMENT_MS = 120;

export const load = (async ({ params, locals, isDataRequest }) => {
	const published = await locals.database?.getById(params.id);

	if (!published) {
		error(404, 'fuiz was not found');
	}

	const fuiz = fixPublish(published);

	const details = readDetails(fuiz, locals.blobStorage);

	const isHereSoon = Promise.race([
		details.then(
			() => true,
			() => false
		),
		new Promise<boolean>((resolve) => setTimeout(() => resolve(false), MOMENT_MS))
	]);

	return {
		fuiz,
		preview: fuiz.thumbnail
			? { src: fuiz.thumbnail, alt: fuiz.thumbnail_alt ?? fuiz.title }
			: undefined,
		// Opened from within the app, the page shows the fuiz's details from the database at
		// once and its questions as they arrive, unless they are here within a moment: then
		// nothing has to make room for them. A full page load waits for everything, so the
		// questions are in the HTML.
		details: isDataRequest && !(await isHereSoon) ? details : await details
	};
}) satisfies PageServerLoad;
