import { json } from '@sveltejs/kit';
import type { SearchFilters } from '$lib/db/base';
import { LIBRARY_PAGE_SIZE as PAGE_SIZE } from '$lib/db/search';
import {
	asSubject,
	isBrowsing,
	type LibraryListing,
	type LibraryRow,
	readLibraryQuery
} from '$lib/libraryQuery';
import { baseLocale, isLocale } from '$lib/paraglide/runtime';
import { fixPublish } from '$lib/serverOnlyUtils';
import { subjectNamed } from '$lib/subjectStyle';
import type { RequestHandler } from './$types';

/** Subject rows shown when browsing, the subjects with the most fuizzes */
const SUBJECT_ROWS = 6;
const ROW_SIZE = 12;

/**
 * What the library page shows for its query string. An endpoint rather than the page's
 * server load, so the page can keep what it has fetched and show it again at once on the
 * way back from a fuiz. `locale` is the site language the page is in, which picks the
 * default content language.
 */
export const GET: RequestHandler = async ({ locals, url }) => json(await listing(locals, url));

async function listing(locals: App.Locals, url: URL): Promise<LibraryListing> {
	const db = locals.database;
	const availableLanguages = (await db?.getDistinctLanguages()) ?? [];
	const locale = url.searchParams.get('locale');
	const siteLocale = isLocale(locale) ? locale : baseLocale;
	const query = readLibraryQuery(url.searchParams, siteLocale, availableLanguages);
	const filters: SearchFilters = {
		languages: query.languages,
		subjects: query.subjects,
		grades: query.grades,
		community: query.community
	};

	if (!db) {
		return { query, availableLanguages, rows: null, results: [], total: 0 };
	}

	if (isBrowsing(query)) {
		const [community, counts] = await Promise.all([
			db.search('', { ...filters, community: true }, ROW_SIZE),
			db.subjectCounts(filters)
		]);
		const top = counts
			.map(({ subject, count }) => ({ subject: asSubject(subject), count }))
			.filter((row) => row.subject !== undefined)
			.slice(0, SUBJECT_ROWS);
		const candidates = await Promise.all(
			top.map(({ subject }) =>
				db.search('', { ...filters, subjects: subject ? [subject] : [] }, ROW_SIZE * 2)
			)
		);
		// fuizzes not shown in an earlier row come first; ones already shown fill the rest,
		// so a row is never empty while its subject has fuizzes
		const shown = new Set(community.results.map((f) => f.id));
		const subjectRows = top.map(({ subject, count }, i) => {
			const found = candidates[i].results;
			const fuizzes = [
				...found.filter((f) => !shown.has(f.id)),
				...found.filter((f) => shown.has(f.id))
			].slice(0, ROW_SIZE);
			for (const f of fuizzes) shown.add(f.id);
			return { subject: subject ?? null, total: count, fuizzes: fuizzes.map(fixPublish) };
		});
		const rows: LibraryRow[] = [
			...(community.total
				? [{ subject: null, total: community.total, fuizzes: community.results.map(fixPublish) }]
				: []),
			...subjectRows
		];
		return { query, availableLanguages, rows, results: [], total: 0 };
	}

	const page = await db.search(
		query.term,
		{ ...filters, named: subjectNamed(query.term, siteLocale) },
		PAGE_SIZE
	);
	return {
		query,
		availableLanguages,
		rows: null,
		results: page.results.map(fixPublish),
		total: page.total,
		close: page.close
	};
}
