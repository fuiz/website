import { updated } from '$app/state';

/** The zip library, loaded only when a fuiz is exported or imported: most pages never need it */
export async function loadJSZip() {
	try {
		return (await import('jszip')).default;
	} catch (error) {
		// On a page from before an update of the site the file is gone for good, so only a
		// new page can get it. Quizzes are stored as they are edited, so nothing is lost.
		if (await updated.check().catch(() => false)) location.reload();
		throw error;
	}
}
