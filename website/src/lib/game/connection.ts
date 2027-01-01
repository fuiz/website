import { gameUrl } from '$lib/addresses';
import { bring } from '$lib/util';

/** How long to wait for an answer, as a weak signal can leave a request hanging for minutes. */
const PATIENCE_MS = 10_000;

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

/** Asks the server whether a game is on. */
export async function checkGame(code: string): Promise<'on' | 'over' | 'unreachable'> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), PATIENCE_MS);
	try {
		const res = await bring(gameUrl('/alive/' + encodeURIComponent(code)), {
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
