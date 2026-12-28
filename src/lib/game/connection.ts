import { env } from '$env/dynamic/public';
import { bring } from '$lib/util';

/** How often to try getting back into a game that was under way: about two minutes' worth. */
export const RECONNECT_ATTEMPTS = 30;

/** How often to try reaching a game that was never joined, before saying it can't be. */
export const CONNECT_ATTEMPTS = 3;

/**
 * Asks the server whether a game is still on, after a pause that grows with each attempt.
 * The pause is partly random, so a class that drops off the Wi-Fi together doesn't come
 * back in the same instant.
 */
export async function gameStatus(
	code: string,
	attempt: number
): Promise<'on' | 'over' | 'unreachable'> {
	const pause = Math.min(300 * 2 ** attempt, 4000) * (0.5 + Math.random());
	await new Promise((resolve) => setTimeout(resolve, pause));

	const res = await bring(env.PUBLIC_BACKEND_URL + '/alive/' + encodeURIComponent(code), {
		method: 'GET',
		mode: 'cors'
	});
	// A server that is restarting or overloaded says nothing about the game. A code it
	// can't make sense of gets a 404, and is no game either.
	if (res === undefined || res.status >= 500 || res.status === 429) return 'unreachable';
	return (await res.text()) === 'true' ? 'on' : 'over';
}
