import { error } from '@sveltejs/kit';
import { isLocale } from '$lib/paraglide/runtime';
import type { LayoutLoad } from './$types';

export const prerender = false;

// The reroute hook strips a real locale prefix before routing, so anything left in
// `locale` is an unknown path segment (/nonexistent, /xx/library) and not a language.
export const load: LayoutLoad = ({ params, data }) => {
	if (params.locale !== undefined && !isLocale(params.locale)) {
		error(404, 'Not Found');
	}
	return data;
};
