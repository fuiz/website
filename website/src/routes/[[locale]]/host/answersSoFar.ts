import { removeIds } from '$lib/quiz/ids';
import type { FuizConfig } from '$lib/types';
import type { SummaryView } from './fromClient';

/** What everyone answered on each slide, by the slide's index. */
export type AnswersSoFar = Record<number, { name: string; answer: string }[]>;

/**
 * While a game goes on, what is kept outlives the tab, for a host who closed it by mistake or
 * carried on in another one. It holds what a class wrote, so once the game is over it stays with
 * the tab showing the results, and what an abandoned game left behind goes after a day.
 */
const KEPT_MS = 24 * 60 * 60 * 1000;
const GAMES_KEY = 'games_kept';

/** When each game that something is kept of was last touched. */
function gamesKept(): Record<string, number> {
	try {
		const games = JSON.parse(localStorage.getItem(GAMES_KEY) ?? '{}');
		return typeof games === 'object' && games !== null ? games : {};
	} catch {
		return {};
	}
}

/** The tab's own is for when the other is full. */
const places = [() => localStorage, () => sessionStorage];

const prefix = (code: string) => `${code}_answers_`;
const endKey = (code: string) => `${code}_end`;
const resultsKey = (code: string) => `${code}_results`;

/** Clears what games left behind that nobody came back to. */
export function clearOldGames(now = Date.now()) {
	try {
		const games = gamesKept();
		const old = Object.keys(games).filter((code) => !(now - games[code] < KEPT_MS));
		if (old.length === 0) return;
		for (const code of old) {
			clear(code, localStorage);
			delete games[code];
		}
		localStorage.setItem(GAMES_KEY, JSON.stringify(games));
	} catch {
		// Storage is blocked, so there is nothing to clear
	}
}

function keep(code: string, key: string, value: unknown) {
	clearOldGames();
	localStorage.setItem(GAMES_KEY, JSON.stringify({ ...gamesKept(), [code]: Date.now() }));
	localStorage.setItem(key, JSON.stringify(value));
}

/** From here on only this tab has them: leaving the results discards them, as the page says. */
function keepInTab(code: string) {
	const own = Object.keys(localStorage).filter((key) => belongs(key, code));
	for (const key of own) {
		const value = localStorage.getItem(key);
		if (value !== null) sessionStorage.setItem(key, value);
		localStorage.removeItem(key);
	}
	const { [code]: _, ...games } = gamesKept();
	localStorage.setItem(GAMES_KEY, JSON.stringify(games));
}

const belongs = (key: string, code: string) =>
	key.startsWith(prefix(code)) || key === endKey(code) || key === resultsKey(code);

function clear(code: string, store: Storage) {
	for (const key of Object.keys(store)) if (belongs(key, code)) store.removeItem(key);
}

/**
 * Keeps every slide's answers. The server only tells who answered what while the slide is up,
 * so a host who refreshed in the middle of a game, or came back to it in another tab, would
 * otherwise save a report without the answers to the questions before.
 */
export const answersSoFar = {
	load(code: string): AnswersSoFar {
		const found: AnswersSoFar = {};
		for (const place of places) {
			try {
				const store = place();
				for (const key of Object.keys(store)) {
					if (!key.startsWith(prefix(code))) continue;
					const answers = JSON.parse(store.getItem(key) ?? 'null');
					if (Array.isArray(answers)) found[Number(key.slice(prefix(code).length))] = answers;
				}
			} catch {
				// Storage is blocked, so there is nothing to find
			}
		}
		return found;
	},

	save(code: string, index: number, answers: AnswersSoFar[number]) {
		try {
			keep(code, prefix(code) + index, answers);
		} catch {
			// Blocked or full: they are still in memory, and the tab may have room of its own
			try {
				sessionStorage.setItem(prefix(code) + index, JSON.stringify(answers));
			} catch {
				// Nor has it
			}
		}
	},

	/** For a new game, as codes come round again. */
	forget(code: string) {
		for (const place of places) {
			try {
				clear(code, place());
			} catch {
				// Nothing was stored to begin with
			}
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
 * Keeps the results of a finished game. The server forgets them soon, and a browser may reload
 * a page left alone for a while, before the report was saved.
 */
export const gameResults = {
	load(code: string): SummaryView | undefined {
		try {
			return summaryIn(JSON.parse(sessionStorage.getItem(resultsKey(code)) ?? 'null'));
		} catch {
			return undefined;
		}
	},

	save(code: string, summary: SummaryView) {
		try {
			keepInTab(code);
			sessionStorage.setItem(resultsKey(code), JSON.stringify(summary));
		} catch {
			// Blocked or full: the results are there until the page closes
		}
	}
};

/** The results that were kept, also by a page from before 2027. */
function summaryIn(kept: SummaryView | KeptBefore2027 | null): SummaryView | undefined {
	if (kept === null || 'kind' in kept) return kept ?? undefined;
	const { config, results, team_mapping, ...rest } = kept.Game.Summary;
	return {
		kind: 'Summary',
		...rest,
		config: removeIds(config),
		results: Object.entries(results),
		team_mapping: Object.entries(team_mapping)
	};
}

type KeptBefore2027 = {
	Game: {
		Summary: Omit<SummaryView, 'kind' | 'config' | 'results' | 'team_mapping'> & {
			config: FuizConfig;
			results: Record<string, number[]>;
			team_mapping: Record<string, string[]>;
		};
	};
};
