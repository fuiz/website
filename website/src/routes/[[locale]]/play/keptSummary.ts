import type { RecapEntry } from '$lib/feedback/recap/context';
import type { SummaryView } from '$lib/play/fromClient';

/**
 * The end of the last game played in this tab. The server forgets a game soon after it is
 * over, and phones reload pages left alone for a while, so without this a player coming back
 * to their results would find them gone.
 */
export type KeptSummary = {
	code: string;
	summary: SummaryView;
	recap: RecapEntry[];
	name?: string;
	team?: string;
};

const KEY = 'last_summary';

export function readSummary(code: string): KeptSummary | undefined {
	try {
		const kept: KeptSummary | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
		// The site kept something else here until 2027.
		return kept?.code === code && kept.summary ? kept : undefined;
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
