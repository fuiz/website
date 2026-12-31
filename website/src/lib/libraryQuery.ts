/**
 * The library's search and filters, as kept in the page URL:
 * `/library?q=volcano&subject=Science&grade=Grade+5&lang=de&community=1`.
 *
 * Without `lang`, the library shows the visitor's site language when it has
 * fuizzes in it; `lang=all` shows every language.
 */

import { grades, type PublishedFuiz, subjects } from '$lib/types';

type Grade = (typeof grades)[number];
export type Subject = (typeof subjects)[number];

export type LibraryQuery = {
	term: string;
	/** Empty for every language */
	languages: string[];
	subjects: Subject[];
	grades: Grade[];
	community: boolean;
};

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

/** The subject with this exact name, if it is one */
export const asSubject = (name: string): Subject | undefined => subjects.find((s) => s === name);

export type LibraryRow = {
	/** A subject, or null for the community row */
	subject: Subject | null;
	total: number;
	fuizzes: PublishedFuiz[];
};

export type LibraryListing = {
	query: LibraryQuery;
	availableLanguages: string[];
	/** Rows by subject when browsing, otherwise null and the results are a grid */
	rows: LibraryRow[] | null;
	results: PublishedFuiz[];
	total: number;
	/** Nothing matched the search as typed; the results only come close */
	close?: boolean;
	/** The server couldn't be reached, so there is nothing to show */
	failed?: boolean;
};
