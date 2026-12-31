import { env } from '$env/dynamic/public';
import { bring } from '$lib/util';

/** How often to try getting back into a game that was under way: about two minutes' worth. */
export const RECONNECT_ATTEMPTS = 30;

/** How often to try reaching a game that was never joined, before saying it can't be. */
export const CONNECT_ATTEMPTS = 3;

/** How long to wait for an answer, as a weak signal can leave a request hanging for minutes. */
export const PATIENCE_MS = 10_000;

/** How long a server that is there may take over a reply before something else is the matter. */
export const SILENCE_MS = 4_000;

/** How many digits a game code has. */
const CODE_LENGTH = 5;

/** Arabic, Persian and Devanagari digits, each as the first of its ten. */
const ZEROS = ['\u0660', '\u06f0', '\u0966'].map((zero) => zero.charCodeAt(0));

/**
 * The game code in what someone typed or pasted. Phones set to Arabic or Chinese type other
 * digits than the ones on the host's screen, people split the code with spaces, and some
 * paste the whole invitation link or the message the code came in.
 */
export function readGameCode(text: string): string {
	const plain = text
		.normalize('NFKC')
		.replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f]/g, (digit) => {
			const code = digit.charCodeAt(0);
			const zero = ZEROS.find((first) => code >= first && code < first + 10) ?? code;
			return String(code - zero);
		});
	const linked = /[?&]code=([^&#\s]+)/i.exec(plain)?.[1];
	const inWords = (plain.match(/\d+/g) ?? []).filter((run) => run.length === CODE_LENGTH);
	const found = linked ?? (inWords.length === 1 ? inWords[0] : plain);
	return found.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase();
}

/** Runs `wake` when a phone comes back on, or back online. Returns how to stop listening. */
export function onReturn(wake: () => void): () => void {
	const seen = () => {
		if (document.visibilityState === 'visible') wake();
	};
	window.addEventListener('online', wake);
	document.addEventListener('visibilitychange', seen);
	return () => {
		window.removeEventListener('online', wake);
		document.removeEventListener('visibilitychange', seen);
	};
}

/** Waits, but no longer than it takes for the phone to be back. */
async function pause(ms: number) {
	await new Promise<void>((resolve) => {
		const done = () => {
			clearTimeout(timer);
			stop();
			resolve();
		};
		const timer = setTimeout(done, ms);
		const stop = onReturn(done);
	});
}

/** Asks the server whether a game is on. */
export async function checkGame(code: string): Promise<'on' | 'over' | 'unreachable'> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), PATIENCE_MS);
	try {
		const res = await bring(env.PUBLIC_BACKEND_URL + '/alive/' + encodeURIComponent(code), {
			method: 'GET',
			mode: 'cors',
			signal: controller.signal
		});
		// A server that is restarting or overloaded says nothing about the game. A code it
		// can't make sense of gets a 404, and is no game either.
		if (res === undefined || res.status >= 500 || res.status === 429) return 'unreachable';
		return (await res.text()) === 'true' ? 'on' : 'over';
	} catch {
		// Cut off partway through the answer
		return 'unreachable';
	} finally {
		clearTimeout(timer);
	}
}

/**
 * Asks the server whether a game is still on, after a pause that grows with each attempt.
 * The pause is partly random, so a class that drops off the Wi-Fi together doesn't come
 * back in the same instant.
 */
export async function gameStatus(
	code: string,
	attempt: number
): Promise<'on' | 'over' | 'unreachable'> {
	await pause(Math.min(300 * 2 ** attempt, 4000) * (0.5 + Math.random()));
	return checkGame(code);
}
