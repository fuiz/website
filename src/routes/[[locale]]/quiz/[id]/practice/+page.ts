import { getCreation, loadLocalOnly } from '$lib/storage';
import type { PageLoad } from './$types';

// The quiz lives in the browser's own storage, so there is nothing to render on the server
export const ssr = false;

export const load: PageLoad = async ({ params }) => {
	const id = parseInt(params.id, 10);
	if (Number.isNaN(id)) return { quiz: undefined };
	try {
		return { quiz: await getCreation(id, await loadLocalOnly()) };
	} catch (error) {
		console.error('Failed to read the quiz', error);
		return { quiz: undefined, blocked: true };
	}
};
