import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const _excludeFromSitemap = true;

/** A share link that lost its end says so, rather than "GET method not allowed" */
export const load: PageLoad = () => error(404, 'no fuiz given');
