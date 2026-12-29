import type { IdlessFuizConfig } from './types';

const QUIZ_KEY = 'quiz_being_played';

/**
 * The quiz of the last game started in this tab, all of it. Once a game is ended early, the
 * server only knows the questions that were played, and playing again takes the rest too.
 */
export const wholeQuiz = {
	keep(code: string, config: IdlessFuizConfig) {
		try {
			sessionStorage.setItem(QUIZ_KEY, JSON.stringify({ code, config }));
		} catch {
			// Blocked or full: playing again is left with what the server knows
		}
	},

	/** The whole quiz, when the server has only told of its first `played` questions. */
	of(code: string, played: number): IdlessFuizConfig | undefined {
		try {
			const kept = JSON.parse(sessionStorage.getItem(QUIZ_KEY) ?? 'null');
			if (kept?.code !== code || !Array.isArray(kept.config?.slides)) return undefined;
			return kept.config.slides.length > played ? kept.config : undefined;
		} catch {
			return undefined;
		}
	}
};
