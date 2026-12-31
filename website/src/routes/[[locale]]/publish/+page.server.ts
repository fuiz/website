import { getLocale } from '$lib/paraglide/runtime';
import { getAccount, getReadyMade } from '$lib/server/library';
import type { PageServerLoad } from './$types';

export const prerender = false;
// About the visitor's own quizzes, so there's nothing to index.
export const _excludeFromSitemap = true;

/**
 * Who is signed in to publish, if anyone. Nobody is sent off to sign in from here: the page
 * first says what for, among a few others from the library.
 */
export const load = (async ({ fetch }) => {
	const account = await getAccount(fetch);
	return { account, others: account ? [] : await getReadyMade(fetch, getLocale()) };
}) satisfies PageServerLoad;
