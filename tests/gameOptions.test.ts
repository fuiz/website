import { beforeEach, describe, expect, it } from 'bun:test';
import {
	lastGameOptions,
	musicWasOn,
	openGame,
	rememberGameOptions,
	rememberMusic
} from '../src/lib/gameOptions';
import { remembered } from '../src/lib/remembered';

describe('game options', () => {
	beforeEach(() => remembered.forget('game_options'));

	it('comes back as it was left', () => {
		const options = { ...lastGameOptions(), teams: true, nameStyle: { Roman: 3 } as const };
		rememberGameOptions(options);
		expect(lastGameOptions()).toEqual(options);
	});

	it('passes over settings it no longer knows', () => {
		const usual = lastGameOptions();
		const kept = { symbols: 'toString', teamSize: 99, nameStyle: { Elf: 2 }, extra: true };
		remembered.set('game_options', JSON.stringify({ ...kept, leaderboard: false }));
		expect(lastGameOptions()).toEqual({ ...usual, leaderboard: false });
		remembered.set('game_options', '{broken');
		expect(lastGameOptions()).toEqual(usual);
	});

	it('keeps the music off once muted', () => {
		remembered.forget('music');
		expect(musicWasOn()).toBe(true);
		rememberMusic(false);
		expect(musicWasOn()).toBe(false);
		rememberMusic(true);
		expect(musicWasOn()).toBe(true);
	});

	it('knows the game left open until it is over', () => {
		openGame.set('12345');
		expect(openGame.get()).toBe('12345');
		openGame.forget();
		expect(openGame.get()).toBeUndefined();
	});
});
