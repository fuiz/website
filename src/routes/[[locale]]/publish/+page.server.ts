import { type Actions, redirect } from '@sveltejs/kit';
import { createGitClient } from '$lib/git/factory';
import { getAuthenticatedProvider, getTokens } from '../../api/git/gitUtil';
import type { PageServerLoad } from './$types';

export const prerender = false;
// Redirects to the login page for crawlers, so there's nothing to index.
export const _excludeFromSitemap = true;

export const load = (async ({ cookies, url }) => {
	// Back to this very page after signing in, with the quiz it was opened for
	const login = `/api/git/login?return=${encodeURIComponent(url.pathname + url.search)}`;

	// Check if user is authenticated with any Git provider
	const provider = getAuthenticatedProvider(cookies);
	console.log('[publish load] Provider:', provider);

	if (!provider) {
		console.log('[publish load] No provider found, redirecting to login');
		// Not authenticated, redirect to Git login
		redirect(303, login);
	}

	const tokens = getTokens(cookies, provider);
	console.log('[publish load] Tokens:', tokens ? 'present' : 'missing');
	if (!tokens) {
		console.log('[publish load] No tokens found, redirecting to login');
		redirect(303, login);
	}

	// Verify authentication by getting user info
	try {
		const client = createGitClient(provider, tokens);
		const user = await client.getCurrentUser();
		console.log('[publish load] User authenticated:', user.username);
		return {};
	} catch (error) {
		// Token invalid, redirect to login
		console.error('[publish load] Token verification failed:', error);
		redirect(303, login);
	}
}) satisfies PageServerLoad;

export const actions: Actions = {};
