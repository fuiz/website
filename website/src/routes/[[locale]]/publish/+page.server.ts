import { createGitClient } from '$lib/git/factory';
import { getLocale } from '$lib/paraglide/runtime';
import { getReadyMade } from '$lib/server/library';
import { getAuthenticatedProvider, getTokens } from '../../api/git/gitUtil';
import type { PageServerLoad } from './$types';

export const prerender = false;
// About the visitor's own quizzes, so there's nothing to index.
export const _excludeFromSitemap = true;

/**
 * Who is signed in to publish, if anyone. Nobody is sent off to sign in from here: the page
 * first says what for, among a few others from the library.
 */
export const load = (async ({ cookies, fetch }) => {
	const signedOut = async () => ({
		account: undefined,
		others: await getReadyMade(fetch, getLocale())
	});
	const provider = getAuthenticatedProvider(cookies);
	const tokens = provider && getTokens(cookies, provider);
	if (!provider || !tokens) return signedOut();
	try {
		const { name, username } = await createGitClient(provider, tokens).getCurrentUser();
		return { account: { name: name || username }, others: [] };
	} catch (error) {
		// The sign-in has run out
		console.error('Failed to get who is signed in', error);
		return signedOut();
	}
}) satisfies PageServerLoad;
