const KEY = 'quizzes';

/** How many are shown on the main page */
export const OWN_SHOWN = 3;

/**
 * Remembers whether there are quizzes in this browser, so that the main page can be drawn for
 * whoever has some from the first frame: a script in `app.html` puts this on the document before
 * anything shows. Without `redraw`, only from the next visit on.
 */
export function noteOwnQuizzes(count: number, redraw = true): void {
	const shown = Math.min(count, OWN_SHOWN);
	try {
		if (shown > 0) localStorage.setItem(KEY, String(shown));
		else localStorage.removeItem(KEY);
	} catch {
		// Storage is blocked, and there are no quizzes then either
	}
	const page = document.documentElement;
	if (shown === 0) delete page.dataset.quizzes;
	else if (redraw) page.dataset.quizzes = String(shown);
}

/** Whether it is worth looking: opening the database would make one for those who have none. */
export async function mayHaveQuizzes(): Promise<boolean> {
	if (document.documentElement.dataset.quizzes) return true;
	if (!('indexedDB' in globalThis)) return false;
	// Not in every browser
	if (!indexedDB.databases) return true;
	return (await indexedDB.databases()).some(({ name }) => name === 'FuizDB');
}
