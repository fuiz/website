/**
 * The player's answer to the question being played, kept through a refresh or a dropped
 * connection. The server never sends it back, so without this a player who had answered
 * would be asked again, and then told that their time ran out. What is in it is up to the
 * client (lib/client), which gets it back as it was.
 */
const KEY = 'own_answer';

/**
 * The other games this browser has open keep their own, in their tabs. A tab closed by mistake
 * and opened again has nothing but the last one given in any of them.
 */
const stores = [() => sessionStorage, () => localStorage];

export function readOwnAnswer(): string | undefined {
	try {
		for (const store of stores) {
			const kept = store().getItem(KEY);
			if (kept !== null) return kept;
		}
	} catch {
		// Storage is blocked, so nothing was kept
	}
	return undefined;
}

export function writeOwnAnswer(answer: string | null) {
	try {
		for (const store of stores) {
			if (answer === null) store().removeItem(KEY);
			else store().setItem(KEY, answer);
		}
	} catch {
		// Storage is blocked or full; the game goes on without
	}
}
