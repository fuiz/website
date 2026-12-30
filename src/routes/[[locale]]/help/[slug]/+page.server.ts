import { error } from '@sveltejs/kit';
import { topics } from '$lib/help/topics';
import { readHelp } from '$lib/server/help';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params: { slug, locale } }) => {
	void locale;
	if (!topics.some((group) => group.topics.some((topic) => topic.slug === slug))) error(404);
	const { fields, blocks } = await readHelp(slug);
	return { slug, title: fields.title, description: fields.description, blocks };
};
