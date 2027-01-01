import { onceRead } from '$lib/navigation/firstPage';
import { getCreation, loadLocalOnly } from '$lib/storage';
import type { PageLoad } from './$types';

async function read(id: number) {
	if (Number.isNaN(id)) return undefined;
	try {
		const db = await loadLocalOnly();
		const exportedFuiz = await getCreation(id, db);
		return exportedFuiz && { id, exportedFuiz, db };
	} catch (error) {
		console.error('Failed to read the quiz', error);
		return 'blocked' as const;
	}
}

export const load: PageLoad = async ({ params }) => {
	const id = parseInt(params.id, 10);
	return { quiz: await onceRead(() => read(id)) };
};
