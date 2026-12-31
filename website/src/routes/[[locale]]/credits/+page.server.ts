import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { localizeHref } from '$lib/paraglide/runtime';
import type { PageServerLoad } from './$types';

export const _excludeFromSitemap = true;

/** Where the people behind Fuiz were, before they were a part of what it is about */
export const load: PageServerLoad = () => {
	redirect(301, resolve(localizeHref('/about') as '/'));
};
