import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { localizeHref } from '$lib/paraglide/runtime';
import type { PageLoad } from './$types';

// Only redirects, so there's nothing to index.
export const _excludeFromSitemap = true;

// Picking a quiz to host is what the gallery already does, so this route defers to it.
export const load: PageLoad = () => {
	redirect(307, resolve(localizeHref('/create')));
};
