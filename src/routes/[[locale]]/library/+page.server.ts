import type { SearchFilters } from '$lib/db/base';
import { LIBRARY_PAGE_SIZE as PAGE_SIZE } from '$lib/db/search';
import { asSubject, isBrowsing, readLibraryQuery, type Subject } from '$lib/libraryQuery';
import { getLocale } from '$lib/paraglide/runtime';
import { fixPublish } from '$lib/serverOnlyUtils';
import type { PublishedFuiz } from '$lib/types';
import type { PageServerLoad } from './$types';

/** Subject rows shown when browsing, the subjects with the most fuizzes */
const SUBJECT_ROWS = 6;
const ROW_SIZE = 12;

export type LibraryRow = {
	/** A subject, or null for the community row */
	subject: Subject | null;
	total: number;
	fuizzes: PublishedFuiz[];
};

export const load = (async ({ locals, url }) => {
	const db = locals.database;
	const availableLanguages = (await db?.getDistinctLanguages()) ?? [];
	const query = readLibraryQuery(url.searchParams, getLocale(), availableLanguages);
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

	const page = await db.search(query.term, filters, PAGE_SIZE);
	return {
		query,
		availableLanguages,
		rows: null,
		results: page.results.map(fixPublish),
		total: page.total
	};
}) satisfies PageServerLoad;
