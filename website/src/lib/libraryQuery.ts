/**
 * The library's search and filters, as kept in the page URL:
 * `/library?q=volcano&subject=Science&grade=Grade+5&lang=de&community=1`.
 *
 * Without `lang`, the library shows the visitor's site language when it has
 * fuizzes in it; `lang=all` shows every language.
 */

import type { LibraryQuery } from '$lib/client';
import type { Locale } from '$lib/paraglide/runtime';
import { subjectNamed } from '$lib/subjectStyle';
import { grades, subjects } from '$lib/types';

const ALL_LANGUAGES = 'all';

/** The longest search the library looks up */
export const MAX_TERM_LENGTH = 200;

/** Deep pages cost a scan of everything before them; past this, narrow the search */
export const MAX_OFFSET = 2400;

const baseLanguage = (code: string) => code.split('-')[0];

/** The site language, or its other variants (Brazilian Portuguese finds Portuguese) */
function defaultLanguages(siteLanguage: string, availableLanguages: string[]): string[] {
	if (availableLanguages.includes(siteLanguage)) return [siteLanguage];
	return availableLanguages.filter((code) => baseLanguage(code) === baseLanguage(siteLanguage));
}

/** What is searched for what was typed: extra spaces make no difference */
export const searchTerm = (typed: string) =>
	typed.replace(/\s+/gu, ' ').trim().slice(0, MAX_TERM_LENGTH);

const pick = <T extends string>(values: string[], allowed: readonly T[]): T[] =>
	allowed.filter((value) => values.includes(value));

export function readLibraryQuery(
	params: URLSearchParams,
	siteLanguage: string,
	availableLanguages: string[]
): LibraryQuery {
	const lang = params.get('lang');
	const languages =
		lang === null
			? defaultLanguages(siteLanguage, availableLanguages)
			: lang === ALL_LANGUAGES
				? []
				: availableLanguages.filter((code) => lang.split(',').includes(code));
	return {
		term: searchTerm(params.get('q') ?? ''),
		languages,
		subjects: pick(params.getAll('subject'), subjects),
		grades: pick(params.getAll('grade'), grades),
		community: params.get('community') === '1'
	};
}

/** The URL search string for a query, leaving out `lang` when it is the default */
export function libraryQueryString(
	query: LibraryQuery,
	siteLanguage: string,
	availableLanguages: string[]
): string {
	const params = new URLSearchParams();
	const term = searchTerm(query.term);
	if (term) params.set('q', term);
	for (const subject of query.subjects) params.append('subject', subject);
	for (const grade of query.grades) params.append('grade', grade);
	if (query.community) params.set('community', '1');
	if (query.languages.join(',') !== defaultLanguages(siteLanguage, availableLanguages).join(',')) {
		params.set('lang', query.languages.length ? query.languages.join(',') : ALL_LANGUAGES);
	}
	const search = params.toString();
	return search ? `?${search}` : '';
}

/** Browsing shows rows by subject; anything more specific shows a results grid */
export const isBrowsing = (query: LibraryQuery) =>
	!query.term.trim() && !query.subjects.length && !query.grades.length && !query.community;

/**
 * What to ask the library server for the page at an address. Its own language and the names of
 * subjects in it are for the page to know.
 */
export function libraryQuestion(params: URLSearchParams, locale: Locale): URLSearchParams {
	const asked = new URLSearchParams(params);
	asked.set('locale', locale);
	const named = subjectNamed(searchTerm(params.get('q') ?? ''), locale);
	if (named) asked.set('named', named);
	return asked;
}
