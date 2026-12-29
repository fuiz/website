import { browser } from '$app/environment';

let started = false;

/** For the layout to say, once the first page is up */
export const siteStarted = () => {
	started = true;
};

/** Whether this is about a page opened from another one, rather than by its address */
export const isStarted = () => started;

/**
 * For a page's `load`, about what is kept in this browser. Opened from another page, a page
 * waits for it, and goes up whole in place of the last one. Opened by its address there is
 * nothing to look at yet, so it goes up at once and shows that it is loading.
 */
export async function onceRead<T>(read: () => Promise<T>): Promise<{ read: T | Promise<T> }> {
	if (!browser) return { read: new Promise<T>(() => {}) };
	const reading = read();
	return { read: started ? await reading : reading };
}
