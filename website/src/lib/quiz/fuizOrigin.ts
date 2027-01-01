import { remembered } from '$lib/remembered';

/**
 * Which local creation a game was launched from. The backend is never told, so this is
 * stashed alongside the watcher id and read back when the game ends, and it's what lets a
 * saved report link to the quiz that produced it, and it survives a mid-game reload.
 */
export type FuizOrigin = { uniqueId: string; versionId: number };

export function getFuizOrigin(code: string): FuizOrigin | undefined {
	const raw = remembered.get(code + '_fuiz');
	if (!raw) return undefined;
	try {
		return JSON.parse(raw) as FuizOrigin;
	} catch {
		return undefined;
	}
}

/** Remembers where the quiz of a game is from, or that it isn't from any kept here. */
export function keepFuizOrigin(code: string, origin: FuizOrigin | undefined) {
	if (origin) {
		remembered.set(code + '_fuiz', JSON.stringify(origin));
	} else {
		// Codes come round again, and this one may have been another quiz's.
		remembered.forget(code + '_fuiz');
	}
}
