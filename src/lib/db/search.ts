/**
 * Shared search query builder for SQLite-compatible databases (D1 and SQLite)
 *
 * A search term goes through the FTS5 index (fuizzes_fts, see src/schema.sql),
 * ranked by BM25 with title matches weighted highest. Without a term, results
 * are the community's fuizzes, newest first, then the generated ones. Every value is a bound parameter.
 */

import type { SearchFilters } from './base';

/** Fuizzes per page of library results */
export const LIBRARY_PAGE_SIZE = 24;

/** Columns returned for a fuiz; everything but keywords, which only search needs */
export const FUIZ_COLUMNS = [
	'id',
	'storage_id',
	'title',
	'author',
	'language',
	'subjects',
	'grades',
	'slides_count',
	'thumbnail_file',
	'thumbnail_alt',
	'license',
	'generated',
	'git_commit_sha',
	'played_count',
	'view_count',
	'published_at',
	'updated_at'
] as const;

const columns = (table: string) => FUIZ_COLUMNS.map((c) => `${table}.${c}`).join(', ');

/** BM25 weights, in the order of the fuizzes_fts columns: title, author, keywords, subjects, thumbnail_alt */
const RANK = 'bm25(fuizzes_fts, 10.0, 2.0, 4.0, 3.0, 1.0)';

/**
 * Turns what a person typed into an FTS5 query: every word must match, the
 * last one as a prefix so results follow typing. Quoting each word keeps FTS5
 * syntax (AND, NEAR, column filters, `*`) from being interpreted.
 */
export function ftsQuery(term: string): string | null {
	const words = term.normalize('NFKC').match(/[\p{L}\p{N}]+/gu);
	if (!words) return null;
	return words
		.slice(0, 10)
		.map((word, i, all) => `"${word}"${i === all.length - 1 ? '*' : ''}`)
		.join(' ');
}

export type Statement = { sql: string; params: (string | number | null)[] };

/** WHERE conditions (on `f`) and their parameters for the filters */
function filterConditions(filters: SearchFilters): {
	where: string[];
	params: (string | number)[];
} {
	const where: string[] = [];
	const params: (string | number)[] = [];

	const any = (values: string[] | undefined, clause: string, wrap: (v: string) => string) => {
		if (!values?.length) return;
		where.push(`(${values.map(() => clause).join(' OR ')})`);
		params.push(...values.map(wrap));
	};
	any(filters.languages, 'f.language = ?', (v) => v);
	any(filters.subjects, 'f.subjects LIKE ?', (v) => `%"${v}"%`);
	any(filters.grades, 'f.grades LIKE ?', (v) => `%"${v}"%`);
	if (filters.community) where.push('f.generated = 0');
	return { where, params };
}

export function buildSearchQuery(
	term: string,
	filters: SearchFilters,
	limit: number,
	offset: number
): { page: Statement; count: Statement } {
	const { where, params } = filterConditions(filters);

	const match = ftsQuery(term);
	if (match) {
		where.unshift('fuizzes_fts MATCH ?');
		params.unshift(match);
	}

	const from = match ? 'fuizzes_fts JOIN fuizzes f ON f.rowid = fuizzes_fts.rowid' : 'fuizzes f';
	const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
	// browsing without a term puts fuizzes people made ahead of generated ones
	const order = match ? `${RANK}, f.published_at DESC` : 'f.generated, f.published_at DESC, f.id';

	return {
		page: {
			sql: `SELECT ${columns('f')} FROM ${from} ${filter} ORDER BY ${order} LIMIT ? OFFSET ?`,
			params: [...params, limit, offset]
		},
		count: { sql: `SELECT COUNT(*) AS n FROM ${from} ${filter}`, params }
	};
}

/** Number of fuizzes per subject under the filters, most first */
export function buildSubjectCountQuery(filters: SearchFilters): Statement {
	const { where, params } = filterConditions(filters);
	where.push('j.value IS NOT NULL');
	return {
		sql: `SELECT j.value AS subject, COUNT(*) AS count FROM fuizzes f, json_each(f.subjects) j WHERE ${where.join(' AND ')} GROUP BY j.value ORDER BY count DESC, subject`,
		params
	};
}
