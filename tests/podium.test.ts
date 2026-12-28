import { describe, expect, it } from 'bun:test';
import {
	finalStandings,
	hasWinner,
	NAME_DELAY,
	placeShownAt,
	podiumReveal
} from '../src/lib/game/podium';

describe('podiumReveal', () => {
	it('goes from third place up to the winner, then everyone else', () => {
		const { blocks, rest } = podiumReveal(12);
		expect(blocks).toHaveLength(3);
		expect(blocks[2]).toBeLessThan(blocks[1]);
		expect(blocks[1]).toBeLessThan(blocks[0]);
		expect(blocks[0]).toBeLessThan(rest);
	});

	it('has no beat for a place nobody took', () => {
		const opening = podiumReveal(3).blocks[2];
		expect(podiumReveal(2).blocks).toHaveLength(2);
		expect(podiumReveal(2).blocks[1]).toBe(opening);
		expect(podiumReveal(1).blocks).toEqual([opening]);
	});
});

describe('placeShownAt', () => {
	it('never tells a phone before the podium does, however many played', () => {
		for (const entrants of [1, 2, 3, 12]) {
			const { blocks, rest } = podiumReveal(entrants);
			for (let place = 0; place < entrants; place++) {
				const onScreen = place < blocks.length ? blocks[place] + NAME_DELAY : rest;
				expect(placeShownAt(place)).toBeGreaterThanOrEqual(onScreen);
			}
		}
	});
});

describe('finalStandings', () => {
	it('adds up each slide and sorts best first', () => {
		expect(finalStandings({ a: [1, 0], b: [2, 3], c: [] })).toEqual([
			['b', 5],
			['a', 1],
			['c', 0]
		]);
	});

	it('keeps ties in the order last shown, with newcomers after', () => {
		const shown: [string, number][] = [
			['z', 5],
			['b', 5]
		];
		expect(finalStandings({ a: [5], b: [5], z: [5] }, shown).map(([name]) => name)).toEqual([
			'z',
			'b',
			'a'
		]);
	});
});

describe('hasWinner', () => {
	it('needs points on the board', () => {
		expect(hasWinner([])).toBe(false);
		expect(hasWinner([['a', 0]])).toBe(false);
		expect(hasWinner([['a', 1]])).toBe(true);
	});
});
