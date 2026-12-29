import type { State } from '.';

/** What everyone answered on each slide, by the slide's index. */
export type AnswersSoFar = Record<number, { name: string; answer: string }[]>;

const prefix = (code: string) => `${code}_answers_`;
const endKey = (code: string) => `${code}_end`;
const resultsKey = (code: string) => `${code}_results`;

/**
 * Keeps every slide's answers for as long as the tab is open. The server only tells who
 * answered what while the slide is up, so a host who refreshed in the middle of a game would
 * otherwise save a report without the answers to the questions before.
 */
export const answersSoFar = {
	load(code: string): AnswersSoFar {
		const found: AnswersSoFar = {};
		try {
			for (const key of Object.keys(sessionStorage)) {
				if (!key.startsWith(prefix(code))) continue;
				const answers = JSON.parse(sessionStorage.getItem(key) ?? 'null');
				if (Array.isArray(answers)) found[Number(key.slice(prefix(code).length))] = answers;
			}
		} catch {
			// Storage is blocked, so there is nothing to find
		}
		return found;
	},

	save(code: string, index: number, answers: AnswersSoFar[number]) {
		try {
			sessionStorage.setItem(prefix(code) + index, JSON.stringify(answers));
		} catch {
			// Blocked or full: they are still in memory, and only a refresh loses them
		}
	},

	/** For a new game, as codes come round again. */
	forget(code: string) {
		try {
			for (const key of Object.keys(sessionStorage)) {
				if (key.startsWith(prefix(code))) sessionStorage.removeItem(key);
			}
			sessionStorage.removeItem(endKey(code));
			sessionStorage.removeItem(resultsKey(code));
		} catch {
			// Nothing was stored to begin with
		}
	}
};

/** When a game ended, and its report once that is saved. */
export type GameEnd = { playedAt: number; savedId?: number };

/** Remembers the end of a game, so refreshing the summary doesn't ask to save it twice. */
export const gameEnd = {
	load(code: string): GameEnd | undefined {
		try {
			const end = JSON.parse(sessionStorage.getItem(endKey(code)) ?? 'null');
			return typeof end?.playedAt === 'number' ? end : undefined;
		} catch {
			return undefined;
		}
	},

	save(code: string, end: GameEnd) {
		try {
			sessionStorage.setItem(endKey(code), JSON.stringify(end));
		} catch {
			// Blocked or full: a refresh asks again
		}
	}
};

/**
 * Keeps the results of a finished game for as long as the tab is open. The server forgets them
 * soon, and a browser may reload a page left alone for a while, before the report was saved.
 */
export const gameResults = {
	load(code: string): State | undefined {
		try {
			return JSON.parse(sessionStorage.getItem(resultsKey(code)) ?? 'null') ?? undefined;
		} catch {
			return undefined;
		}
	},

	save(code: string, state: State) {
		try {
			sessionStorage.setItem(resultsKey(code), JSON.stringify(state));
		} catch {
			// Blocked or full: the results are there until the page closes
		}
	}
};
