import { bring } from '$lib/util';

/** When the page was last started over. */
const STARTED_OVER = 'started_over';

/** How soon it may be again, so a page that can't be helped doesn't reload on and on. */
const START_OVER_MS = 60_000;

/**
 * Loads the page anew, for one from before an update of the site. The game remembers this browser,
 * so nothing is lost. Nothing happens if it is no longer `needed` by then.
 */
export async function startOver(needed: () => boolean) {
	// Without a connection there would be no page to come back to
	const page = await bring(location.href, { method: 'HEAD', cache: 'no-store' });
	if (!page?.ok || !needed()) return;
	try {
		if (Date.now() - Number(sessionStorage.getItem(STARTED_OVER)) < START_OVER_MS) return;
		sessionStorage.setItem(STARTED_OVER, String(Date.now()));
	} catch {
		return;
	}
	location.reload();
}
