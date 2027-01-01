import { MAX_TEAM_SIZE } from './client/generated/limits';
import { remembered } from './remembered';
import { DEFAULT_SYMBOL_SET, type SymbolSetName, symbolSets } from './symbols';
import type { NameStyle } from './types';

/** How a host likes a game set up, which is kept from one game to the next. */
export type GameOptions = {
	nameStyle: NameStyle | null;
	questionsOnPlayersDevices: boolean;
	shuffleAnswers: boolean;
	shuffleSlides: boolean;
	leaderboard: boolean;
	/** Whether answering fast earns more */
	speedCounts: boolean;
	teams: boolean;
	teamSize: number;
	assignRandom: boolean;
	censorNames: boolean;
	hostPaced: boolean;
	autoAdvance: boolean;
	symbols: SymbolSetName;
};

const defaults: GameOptions = {
	nameStyle: null,
	questionsOnPlayersDevices: false,
	shuffleAnswers: true,
	shuffleSlides: false,
	leaderboard: true,
	speedCounts: true,
	teams: false,
	teamSize: 4,
	assignRandom: false,
	censorNames: true,
	hostPaced: false,
	autoAdvance: false,
	symbols: DEFAULT_SYMBOL_SET
};

const KEY = 'game_options';

function isNameStyle(value: unknown): value is NameStyle | null {
	if (value === null) return true;
	if (typeof value !== 'object') return false;
	const [[kind, length] = [], ...others] = Object.entries(value);
	return (
		others.length === 0 &&
		(kind === 'Petname' || kind === 'Roman') &&
		(length === 2 || length === 3)
	);
}

/** Whether a stored setting is still one the page offers. */
function isValid(key: string, value: unknown): boolean {
	switch (key) {
		case 'nameStyle':
			return isNameStyle(value);
		case 'teamSize':
			// The server takes a team of one too, but the page doesn't offer that
			return (
				Number.isInteger(value) && (value as number) >= 2 && (value as number) <= MAX_TEAM_SIZE
			);
		case 'symbols':
			return typeof value === 'string' && Object.hasOwn(symbolSets, value);
		default:
			return Object.hasOwn(defaults, key) && typeof value === 'boolean';
	}
}

/** The settings of the last game, or the usual ones for any that weren't kept. */
export function lastGameOptions(): GameOptions {
	try {
		const kept: unknown = JSON.parse(remembered.get(KEY) ?? '{}');
		if (typeof kept !== 'object' || kept === null) return { ...defaults };
		const valid = Object.entries(kept).filter(([key, value]) => isValid(key, value));
		return { ...defaults, ...Object.fromEntries(valid) };
	} catch {
		return { ...defaults };
	}
}

const OPEN_GAME_KEY = 'open_game';

/** The code of the game this browser is hosting, for a host who left it by mistake. */
export const openGame = {
	get: () => remembered.get(OPEN_GAME_KEY),
	set: (code: string) => remembered.set(OPEN_GAME_KEY, code),
	forget: () => remembered.forget(OPEN_GAME_KEY)
};

const MUSIC_KEY = 'music';

/** Whether the music was left on; a host who mutes it doesn't want it back with the next game. */
export function musicWasOn(): boolean {
	return remembered.get(MUSIC_KEY) !== 'off';
}

export function rememberMusic(on: boolean) {
	remembered.set(MUSIC_KEY, on ? 'on' : 'off');
}

export function rememberGameOptions(options: GameOptions) {
	remembered.set(KEY, JSON.stringify(options));
}
