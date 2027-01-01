import { error, redirect } from '@sveltejs/kit';
import { localizeHref } from '$lib/paraglide/runtime';
import { canPractice } from '$lib/question-types/slides';
import { getQuiz } from '$lib/server/library';
import { readDetails } from '../readDetails';
import type { PageServerLoad } from './$types';

export const load = (async ({ params, fetch }) => {
	const fuiz = await getQuiz(fetch, params.id);
	const details = fuiz && (await readDetails(fuiz, fetch));
	if (!fuiz || !details) error(404, 'fuiz was not found');

	// By an old address: its questions have been changed since
	if (!canPractice(details.config)) redirect(307, localizeHref(`/library/public/${params.id}`));

	return { title: fuiz.title, config: details.config };
}) satisfies PageServerLoad;
