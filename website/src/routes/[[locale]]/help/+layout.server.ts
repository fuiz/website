import { helpArticles, readHelp } from '$lib/server/help';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ params }) => {
	// Read, so that all of it comes again in another language
	void params.locale;
	const [articles, index] = await Promise.all([helpArticles(), readHelp('index')]);
	const { empty, ...groups } = index.fields;
	return {
		articles,
		titles: Object.fromEntries(articles.map(({ slug, title }) => [slug, title])),
		groups,
		/** Words of a question that say nothing of what it is about */
		emptyWords: empty.split(' '),
		notHere: index.blocks
	};
};
