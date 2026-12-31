import { error } from '@sveltejs/kit';
import { browser } from '$app/environment';
import { type LibraryListing, readLibraryQuery } from '$lib/libraryQuery';
import { getLocale } from '$lib/paraglide/runtime';
import type { PageLoad } from './$types';

/** How long a listing already fetched in this tab is shown again without asking the server */
const FRESH_MS = 5 * 60 * 1000;

/** Listings this tab has fetched, by query string and site language */
const fetched = new Map<string, { at: number; listing: LibraryListing }>();

/** The languages the library had when it last answered, to read the filters without it */
let knownLanguages: string[] = [];

/**
 * Going back to the library from a fuiz would otherwise wait on the server again, long
 * enough for the layout to put up its loading screen in place of the page. A listing
 * fetched in the last few minutes is shown straight away instead.
 */
export const load: PageLoad = async ({ url, fetch }): Promise<LibraryListing> => {
	const params = new URLSearchParams(url.search);
	params.set('locale', getLocale());
	const key = params.toString();

	const kept = browser ? fetched.get(key) : undefined;
	if (kept && Date.now() - kept.at < FRESH_MS) return kept.listing;

	const response = await fetch(`/api/library/listing?${key}`).catch((cause) => {
		if (!browser) throw cause;
		console.error('Failed to load the library', cause);
	});
	// The page stays up, with the search and filters as they are, and offers to try again
	if (!response) {
		return {
			query: readLibraryQuery(params, getLocale(), knownLanguages),
			availableLanguages: knownLanguages,
			rows: null,
			results: [],
			total: 0,
			failed: true
		};
	}
	if (!response.ok) error(response.status, 'library could not be loaded');
	const listing: LibraryListing = await response.json();
	if (browser) {
		fetched.set(key, { at: Date.now(), listing });
		knownLanguages = listing.availableLanguages;
	}
	return listing;
};
