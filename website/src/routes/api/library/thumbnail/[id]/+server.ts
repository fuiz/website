import { error, redirect } from '@sveltejs/kit';
import { isSafeLibraryId, libraryImageUrl } from '$lib/libraryImages';
import type { RequestHandler } from './$types';

/**
 * GET /api/library/thumbnail/<fuiz id>
 *
 * Thumbnails are stored images now (see `thumbnail_file`); this sends links
 * from before that to the image.
 */
export const GET: RequestHandler = async ({ params, locals }) => {
	if (!isSafeLibraryId(params.id)) {
		error(404, 'Not Found');
	}

	const fuiz = await locals.database?.getById(params.id);
	if (!fuiz?.thumbnail_file) {
		error(404, 'Not Found');
	}

	redirect(301, libraryImageUrl(fuiz.id, fuiz.thumbnail_file, fuiz.git_commit_sha));
};
