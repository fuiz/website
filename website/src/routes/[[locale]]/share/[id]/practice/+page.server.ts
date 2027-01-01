import { redirect } from '@sveltejs/kit';
import { localizeHref } from '$lib/paraglide/runtime';
import { canPractice } from '$lib/question-types/slides';
import type { PageServerLoad } from './$types';

export const load = (async ({ parent }) => {
	const { id, fuiz } = await parent();
	if (!canPractice(fuiz)) redirect(307, localizeHref(`/share/${id}`));
}) satisfies PageServerLoad;
