import { error, redirect } from '@sveltejs/kit';
import { localizeHref } from '$lib/paraglide/runtime';
import { fixPublish } from '$lib/serverOnlyUtils';
import { canPractice } from '../../../../play/practice';
import { readDetails } from '../readDetails';
import type { PageServerLoad } from './$types';

export const load = (async ({ params, locals }) => {
	const published = await locals.database?.getById(params.id);
	const fuiz = published && fixPublish(published);
	const details = fuiz && (await readDetails(fuiz, locals.blobStorage));
	if (!fuiz || !details) error(404, 'fuiz was not found');

	// By an old address: its questions have been changed since
	if (!canPractice(details.config)) redirect(307, localizeHref(`/library/public/${params.id}`));

	return { title: fuiz.title, config: details.config };
}) satisfies PageServerLoad;
