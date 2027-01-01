import { isStarted } from '$lib/navigation/firstPage';
import { getLocalCreations, getLocalReports, loadLocalOnly } from '$lib/storage';
import { creationsEqual, FIRST_PICTURES, galleryCache } from '$lib/storage/galleryCache';
import type { PageLoad } from './$types';

/**
 * Coming from another page, the quizzes are read before this one is shown: a quiz that was just
 * changed is in its new place from the start, and no loading screen comes in between.
 */
export const load: PageLoad = async () => {
	if (!isStarted()) return;
	try {
		const known = galleryCache.status;
		const db = await loadLocalOnly();
		const [creations, reports] = await Promise.all([
			getLocalCreations(db, known?.creations, FIRST_PICTURES),
			getLocalReports(db)
		]);
		if (!known) {
			galleryCache.status = { creations, reports, syncing: false, asking: true, db };
			return;
		}
		known.reports = reports;
		if (!creationsEqual(known.creations, creations)) {
			known.creations = creations;
			known.pendingCreations = undefined;
		}
	} catch (error) {
		// The page tries again, and says so if it can't either
		console.error('Failed to read the quizzes', error);
	}
};
