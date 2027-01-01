import { onceRead } from '$lib/navigation/firstPage';
import { getLocalReports, loadLocalOnly } from '$lib/storage';
import type { PageLoad } from './$types';

/** Reports are saved in the visitor's own browser, so there is nothing here to find. */
export const _excludeFromSitemap = true;

export const load: PageLoad = async () => ({
	/** Those on this device, or nothing when its storage is blocked */
	reports: await onceRead(async () => {
		try {
			return await getLocalReports(await loadLocalOnly());
		} catch (error) {
			console.error('Failed to read the reports', error);
		}
	})
});
