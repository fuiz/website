import type { IdlessFuizConfig } from '$lib/types';

const QUIZ_KEY = 'quiz_being_played';

/** This tab's own first, as another may have started a game since. The other is for a host who
 *  closed the tab by mistake, or went on in a second one. */
const places = [() => sessionStorage, () => localStorage];

/**
 * The quiz of the last game started, all of it. Once a game is ended early, the
 * server only knows the questions that were played, and playing again takes the rest too.
 */
export const wholeQuiz = {
	keep(code: string, config: IdlessFuizConfig) {
		for (const place of places) {
			try {
				place().setItem(QUIZ_KEY, JSON.stringify({ code, config }));
			} catch {
				// Blocked or full: playing again is left with what the server knows
			}
		}
	},

	/** The whole quiz, when the server has only told of its first `played` questions. */
	of(code: string, played: number): IdlessFuizConfig | undefined {
		for (const place of places) {
			try {
				const kept = JSON.parse(place().getItem(QUIZ_KEY) ?? 'null');
				if (kept?.code !== code || !Array.isArray(kept.config?.slides)) continue;
				return kept.config.slides.length > played ? kept.config : undefined;
			} catch {
				// Not to be had from here
			}
		}
		return undefined;
	}
};
