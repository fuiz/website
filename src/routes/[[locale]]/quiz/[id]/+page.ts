import { type Database, getCreation, getLocalReports, loadLocalOnly } from '$lib/storage';
import { getMedia, type Media } from '$lib/types';
import type { PageLoad } from './$types';

// The quiz lives in the browser's own storage, so there is nothing to render on the server
export const ssr = false;

/**
 * Read before the page is shown rather than once it is, so opening a quiz from the create
 * page goes straight to it, with no loading screen in between to glide its tile through.
 */
export const load: PageLoad = async ({ params, depends }) => {
	depends('fuiz:quiz');
	const id = parseInt(params.id, 10);
	if (Number.isNaN(id)) return { quiz: undefined };

	let database: Database;
	try {
		database = await loadLocalOnly();
	} catch (error) {
		console.error('Failed to open the storage', error);
		return { quiz: undefined, blocked: true };
	}
	const fuiz = await getCreation(id, database);
	if (!fuiz) return { quiz: undefined };

	const reports = (await getLocalReports(database)).filter(
		([, report]) => report.fuizUniqueId === fuiz.uniqueId
	);

	return {
		quiz: {
			fuiz,
			media: fuiz.config.slides.reduce<Media | undefined>((p, c) => p || getMedia(c), undefined),
			reports
		}
	};
};
