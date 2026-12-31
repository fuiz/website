import { error, json } from '@sveltejs/kit';
import { canSearchPictures, LAST_PAGE, searchPictures } from '$lib/server/openverse';
import type { RequestHandler } from './$types';

/** Free pictures for a quiz, by the words in `q` */
export const GET: RequestHandler = async ({ url, request, locals, setHeaders }) => {
	// The searches there are in a day are for this site
	if (!canSearchPictures() || request.headers.get('sec-fetch-site') === 'cross-site') error(404);
	const words = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
	const page = Number(url.searchParams.get('page') ?? 1);
	if (!words || !Number.isInteger(page) || page < 1 || page > LAST_PAGE) error(400);
	try {
		const found = await searchPictures(words, page, locals.shareStore);
		setHeaders({ 'cache-control': 'public, max-age=86400' });
		return json(found);
	} catch (cause) {
		console.error('Failed to search for pictures', cause);
		error(502);
	}
};
