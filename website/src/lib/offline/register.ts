import { dev } from '$app/environment';
import { getLocale } from '$lib/paraglide/runtime';
import { LANGUAGE, LANGUAGE_CACHE } from './names';

/**
 * Keeps a copy of the site on this device (service-worker.ts), so that the quizzes on it open
 * without a connection. For whoever has quizzes, not for players: it is some megabytes.
 */
export async function keepOffline(): Promise<void> {
	// Over plain http there is none, as when somebody tries out their own server
	if (dev || !('serviceWorker' in navigator)) return;
	try {
		const cache = await caches.open(LANGUAGE_CACHE);
		await cache.put(LANGUAGE, new Response(getLocale()));
		await navigator.serviceWorker.register('/service-worker.js');
	} catch (error) {
		console.error('Failed to keep the site for when there is no connection', error);
	}
}
