import type { Database, InternalReport, ReportId } from '$lib/storage';
import type { Creation } from '$lib/types';

export type GalleryStatus = {
	creations: Creation[];
	pendingCreations?: Creation[];
	reports: [ReportId, InternalReport][];
	syncing: boolean;
	/** Whether the last sync left something out of the backup */
	syncFailed?: boolean;
	/** Whether that was for being logged out of it */
	signedOut?: boolean;
	/** What the other versions are called of quizzes that were edited on two devices */
	kept?: string[];
	db: Database;
};

/**
 * The gallery as last shown in this tab, so coming back to the create page shows it at
 * once, and where it was scrolled to, instead of the loading screen while the quizzes are
 * read again. Only ever set in the browser.
 */
export const galleryCache: { status?: GalleryStatus } = {};
