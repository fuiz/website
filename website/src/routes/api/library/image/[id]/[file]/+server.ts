import { error } from '@sveltejs/kit';
import {
	isSafeLibraryFile,
	isSafeLibraryId,
	libraryImageCacheControl,
	libraryImageKey
} from '$lib/libraryImages';
import type { RequestHandler } from './$types';

/**
 * GET /api/library/image/<fuiz id>/<file>
 *
 * Serves an image of a library fuiz, stored by the library sync.
 */
export const GET: RequestHandler = async ({ params, url, locals }) => {
	if (!isSafeLibraryId(params.id) || !isSafeLibraryFile(params.file)) {
		error(404, 'Not Found');
	}

	const image = await locals.blobStorage?.getBinary(libraryImageKey(params.id, params.file));
	if (!image) {
		error(404, 'Not Found');
	}

	return new Response(image.body as BodyInit, {
		headers: {
			'content-type': image.contentType ?? 'application/octet-stream',
			'cache-control': libraryImageCacheControl(url.searchParams.has('v')),
			'x-content-type-options': 'nosniff'
		}
	});
};
