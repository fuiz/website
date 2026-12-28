import { beforeEach, describe, expect, it } from 'bun:test';
import { lastGameOptions, rememberGameOptions } from '../src/lib/gameOptions';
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
});
