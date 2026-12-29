import type { RecapEntry } from '$lib/feedback/recap/context';
import type { State } from '.';

/**
 * The end of the last game played in this tab. The server forgets a game soon after it is
 * over, and phones reload pages left alone for a while, so without this a player coming back
 * to their results would find them gone.
 */
export type KeptSummary = {
	code: string;
	state: State;
	recap: RecapEntry[];
	name?: string;
	team?: string;
};

const KEY = 'last_summary';

export function readSummary(code: string): KeptSummary | undefined {
	try {
		const kept: KeptSummary | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
		return kept?.code === code ? kept : undefined;
	} catch {
		return undefined;
	}
}

export function forgetSummary(code: string) {
	try {
		if (readSummary(code)) sessionStorage.removeItem(KEY);
	} catch {
		// Storage is blocked, so nothing was kept
	}
}

export function writeSummary(summary: KeptSummary) {
	try {
		sessionStorage.setItem(KEY, JSON.stringify(summary));
	} catch {
		// Storage is blocked or full; the results stay until the page closes
	}
}
