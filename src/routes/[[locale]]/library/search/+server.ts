import { json } from '@sveltejs/kit';
import { LIBRARY_PAGE_SIZE as PAGE_SIZE } from '$lib/db/search';
import { MAX_OFFSET, readLibraryQuery } from '$lib/libraryQuery';
import { getLocale } from '$lib/paraglide/runtime';
import { fixPublish } from '$lib/serverOnlyUtils';
import { subjectNamed } from '$lib/subjectStyle';
import type { RequestHandler } from './$types';

/** A further page of library results, for the same query string as the library page */
export const GET: RequestHandler = async ({ url, locals }) => {
	const db = locals.database;
	if (!db) return json({ results: [], total: 0 });
	const query = readLibraryQuery(url.searchParams, getLocale(), await db.getDistinctLanguages());
	const offset = Math.min(
		Math.max(Math.floor(Number(url.searchParams.get('offset')) || 0), 0),
		MAX_OFFSET
	);
	const page = await db.search(
		query.term,
		{
			languages: query.languages,
			subjects: query.subjects,
			grades: query.grades,
			community: query.community,
			named: subjectNamed(query.term, getLocale())
		},
		PAGE_SIZE,
		offset
	);
	return json({ results: page.results.map(fixPublish), total: page.total });
};
