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

/** The words typed, with the marks that belong to their letters */
const wordsOf = (term: string): string[] =>
	(term.normalize('NFKC').match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu) ?? []).slice(0, 10);

/** A word as FTS5 looks it up; "Fussball" is also written "Fußball" */
function ftsWord(word: string, prefix: boolean): string {
	const quoted = (text: string) => `"${text}"${prefix ? '*' : ''}`;
	const other = word.includes('ß') ? word.replaceAll('ß', 'ss') : word.replaceAll(/ss/gi, 'ß');
	return other === word ? quoted(word) : `(${quoted(word)} OR ${quoted(other)})`;
}

/**
 * Turns what a person typed into an FTS5 query: every word must match, the
 * last one as a prefix so results follow typing. Quoting each word keeps FTS5
 * syntax (AND, NEAR, column filters, `*`) from being interpreted.
 */
export function ftsQuery(term: string): string | null {
	const words = wordsOf(term);
	if (!words.length) return null;
	return words.map((word, i, all) => ftsWord(word, i === all.length - 1)).join(' AND ');
}

/** The start of a word that a misspelling or another ending of it most likely shares */
function stem(word: string): string {
	const letters = [...word];
	if (letters.length < 5) return word;
	return letters.slice(0, Math.min(6, Math.max(4, Math.ceil(letters.length * 0.6)))).join('');
}

/** Written without spaces, so the index holds whole phrases as one word */
const UNSPACED =
	/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Khmer}\p{Script=Lao}\p{Script=Myanmar}]/u;

/** Arabic without what people leave out or mix up when typing: vowel marks, the letter
 *  stretcher, and which form of alef, yeh and teh marbuta it is */
const ARABIC_MARKS = [...'\u064B\u064C\u064D\u064E\u064F\u0650\u0651\u0652\u0670\u0640'];
const ARABIC_FORMS = [
	['\u0623', '\u0627'],
	['\u0625', '\u0627'],
	['\u0622', '\u0627'],
	['\u0671', '\u0627'],
	['\u0649', '\u064A'],
	['\u0629', '\u0647'],
	// The yeh and kaf of Persian and Urdu keyboards
	['\u06CC', '\u064A'],
	['\u06A9', '\u0643']
];
const ARABIC_FOLDS = [...ARABIC_MARKS.map((mark) => [mark, '']), ...ARABIC_FORMS];

const foldArabic = (text: string) =>
	ARABIC_FOLDS.reduce((folded, [from, to]) => folded.replaceAll(from, to), text);

/** The Arabic "the" is part of the word after it, which "history" leaves out of "the history" */
const withoutArticle = (word: string) => word.replace(/^\u0627\u0644(?=.{3})/u, '');

/** Every two letters next to each other: words of most lengths, where no spaces tell them apart */
const letterPairs = (word: string): string[] => {
	const letters = [...word];
	return letters.length < 3 ? [word] : letters.slice(1).map((letter, i) => letters[i] + letter);
};

const foldedArabic = (column: string) =>
	ARABIC_FOLDS.reduce((sql, [from, to]) => `replace(${sql}, '${from}', '${to}')`, column);

/** One way of finding what was typed */
export type Match = {
	by:
		| { fts: string }
		/** Texts that all have to be somewhere in the title or keywords, or an FTS5 query instead */
		| { inside: string[]; fts?: string; arabic?: boolean }
		/** Texts of which at least half have to be there, those with the most of them first */
		| { some: string[] };
	/** Not quite what was typed */
	close: boolean;
};

/**
 * The ways to look for what was typed, to be tried until one finds something: as typed, then
 * inside longer words ("Wissenschaft" in "Naturwissenschaft"), then with other endings and
 * small misspellings, then with only some of the words ("planets quiz").
 */
export function searchMatches(term: string, subject?: string): Match[] {
	const words = wordsOf(term);
	const lower = words.map((word) => word.toLowerCase());
	const typed = ftsQuery(term);
	// only signs, such as an emoji
	if (!typed) return [{ by: { inside: [term.trim()] }, close: false }];

	const named = (query: string) =>
		subject ? `(${query}) OR subjects : "${subject.replaceAll('"', '')}"` : query;
	if (UNSPACED.test(term)) {
		const pairs = [...new Set(lower.flatMap(letterPairs))].slice(0, 20);
		return [
			{ by: { inside: lower, fts: named(typed) }, close: false },
			...(pairs.length > 1 ? [{ by: { some: pairs }, close: true }] : [])
		];
	}

	// The index splits words at their vowel marks, so there they are only found with them
	const arabic = /\p{Script=Arabic}/u.test(term) ? lower.map(foldArabic).filter(Boolean) : [];

	const bare = arabic.map(withoutArticle);

	const stems = lower.map((word) => ftsWord(stem(word), [...word].length > 3));
	const telling = stems.filter((_, i) => [...words[i]].length > 3);
	return [
		{
			by: arabic.length
				? { inside: arabic, fts: named(typed), arabic: true }
				: { fts: named(typed) },
			close: false
		},
		...(bare.join() !== arabic.join() ? [{ by: { inside: bare, arabic: true }, close: true }] : []),
		...(lower.every((word) => [...word].length > 3)
			? [{ by: { inside: lower }, close: true }]
			: []),
		...(telling.length ? [{ by: { fts: stems.join(' AND ') }, close: true }] : []),
		...(telling.length && stems.length > 1
			? [{ by: { fts: telling.join(' OR ') }, close: true }]
			: [])
	];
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
	/** How to look for the search term, or null to list everything */
	match: Match['by'] | null,
	filters: SearchFilters,
	limit: number,
	offset: number
): { page: Statement; count: Statement } {
	const { where, params } = filterConditions(filters);
	const inside = match && 'inside' in match ? match : undefined;
	const fts = match && 'fts' in match && !inside ? match.fts : undefined;
	const text = (sql: string) => (inside?.arabic ? foldedArabic(`lower(${sql})`) : `lower(${sql})`);
	const all = text(`f.title || ' ' || coalesce(f.keywords, '')`);
	/** Every text somewhere in what `sql` gives; instr as D1 limits LIKE to short patterns */
	const has = (sql: string, texts: string[]) =>
		texts.map(() => `instr(${sql}, ?) > 0`).join(' AND ');
	/** What puts the best matches first, and its parameters */
	let best = '';
	let bestParams: string[] = [];

	if (inside) {
		const matches = has(all, inside.inside);
		if (inside.fts === undefined) where.push(matches);
		else {
			where.push(
				`(f.rowid IN (SELECT rowid FROM fuizzes_fts WHERE fuizzes_fts MATCH ?) OR (${matches}))`
			);
			params.push(inside.fts);
		}
		params.push(...inside.inside);
		best = `(${has(text('f.title'), inside.inside)}) DESC, `;
		bestParams = inside.inside;
	} else if (match && 'some' in match) {
		const found = `(${match.some.map(() => `(instr(${all}, ?) > 0)`).join(' + ')})`;
		where.push(`${found} >= ?`);
		params.push(...match.some, Math.ceil(match.some.length / 2));
		best = `${found} DESC, `;
		bestParams = match.some;
	} else if (fts !== undefined) {
		where.unshift('fuizzes_fts MATCH ?');
		params.unshift(fts);
	}

	const from =
		fts !== undefined ? 'fuizzes_fts JOIN fuizzes f ON f.rowid = fuizzes_fts.rowid' : 'fuizzes f';
	const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
	// browsing without a term puts fuizzes people made ahead of generated ones
	const order =
		fts !== undefined
			? `${RANK}, f.published_at DESC`
			: `${best}f.generated, f.published_at DESC, f.id`;

	return {
		page: {
			sql: `SELECT ${columns('f')} FROM ${from} ${filter} ORDER BY ${order} LIMIT ? OFFSET ?`,
			params: [...params, ...bestParams, limit, offset]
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
