import { updated } from '$app/state';
import { startOver } from '$lib/game/startOver';

export type Screens = typeof import('./gameScreens');

/** Kept once they have come, for the next game in this tab. */
let loaded: Screens | undefined;

/** How long between tries, on a connection that lets go of them. */
const RETRY_MS = 2_000;

/** How many tries before starting over: some browsers remember that a file didn't come. */
const TRIES = 3;

/**
 * Hands over the game's screens as soon as they are here. Returns how to stop waiting. The page
 * starts over for them only once they are `needed`: until then it would drop what is being typed.
 */
export function loadScreens(use: (screens: Screens) => void, needed: () => boolean): () => void {
	let stopped = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function load(attempt: number) {
		try {
			loaded ??= await import('./gameScreens');
		} catch (error) {
			console.error('Failed to load the screens of the game', error);
			// On a page from before an update of the site the file is gone for good
			const outdated = await updated.check().catch(() => false);
			if (!stopped && needed() && (outdated || attempt >= TRIES)) await startOver(needed);
			if (!stopped) timer = setTimeout(() => load(attempt + 1), RETRY_MS);
			return;
		}
		if (!stopped) use(loaded);
	}

	load(1);

	return () => {
		stopped = true;
		clearTimeout(timer);
	};
}
