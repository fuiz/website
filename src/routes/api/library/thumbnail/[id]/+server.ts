import { error } from '@sveltejs/kit';
import { isSafeLibraryId, libraryImageCacheControl } from '$lib/libraryImages';
import { thumbnailContentType } from '$lib/serverOnlyUtils';
import type { RequestHandler } from './$types';

/**
 * GET /api/library/thumbnail/<fuiz id>
 *
 * Serves the thumbnail the library sync generated for a fuiz.
 */
export const GET: RequestHandler = async ({ params, url, locals }) => {
	if (!isSafeLibraryId(params.id)) {
		error(404, 'Not Found');
	}

	const fuiz = await locals.database?.getById(params.id);
	if (!fuiz?.thumbnail) {
		error(404, 'Not Found');
	}

	const bytes = new Uint8Array(fuiz.thumbnail);
	return new Response(bytes, {
		headers: {
			'content-type': thumbnailContentType(bytes),
			'cache-control': libraryImageCacheControl(url.searchParams.has('v')),
			'x-content-type-options': 'nosniff'
		}
	});
};
