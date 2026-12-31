import { describe, expect, it } from 'bun:test';
import {
	finalStandings,
	hasWinner,
	NAME_DELAY,
	placeShownAt,
	podiumReveal,
	sharedPlaces
} from '../src/lib/game/podium';

const scores = (...list: number[]): [string, number][] =>
	list.map((score, index) => [`p${index}`, score]);
const distinct = (count: number) => scores(...Array.from({ length: count }, (_, i) => 100 - i));

describe('sharedPlaces', () => {
	it('gives equal scores the same place and skips the ones they take up', () => {
		expect(sharedPlaces([9, 9, 5, 5, 5, 1])).toEqual([0, 0, 2, 2, 2, 5]);
		expect(sharedPlaces([])).toEqual([]);
	});
});

describe('podiumReveal', () => {
	it('goes from third place up to the winner, then everyone else', () => {
		const { blocks, below, rest } = podiumReveal(distinct(12));
		expect(blocks.map(({ place }) => place)).toEqual([0, 1, 2]);
		expect(blocks[2].at).toBeLessThan(blocks[1].at);
		expect(blocks[1].at).toBeLessThan(blocks[0].at);
		expect(blocks[0].at).toBeLessThan(rest);
		expect(below).toHaveLength(9);
	});

	it('has no beat for a place nobody took', () => {
		const opening = podiumReveal(distinct(3)).blocks[2].at;
		expect(podiumReveal(distinct(2)).blocks.map(({ at }) => at)[1]).toBe(opening);
		expect(podiumReveal(distinct(1)).blocks.map(({ at }) => at)).toEqual([opening]);
	});

	it('raises players who tied together, on the same place', () => {
		const { blocks } = podiumReveal(scores(9, 9, 5, 1));
		expect(blocks.map(({ place }) => place)).toEqual([0, 0, 2]);
		expect(blocks[0].at).toBe(blocks[1].at);
	});

	it('gives everyone sharing a podium place a block, while they fit', () => {
		expect(podiumReveal(scores(9, 7, 5, 5, 5, 1)).blocks).toHaveLength(5);
		const crowd = podiumReveal(scores(...Array.from({ length: 9 }, () => 7)));
		expect(crowd.blocks).toHaveLength(3);
		expect(crowd.below.every(({ place }) => place === 0)).toBe(true);
	});

	it('keeps players without a point off the blocks', () => {
		const { blocks, below } = podiumReveal(scores(9, 5, 0, 0));
		expect(blocks.map(({ name }) => name)).toEqual(['p0', 'p1']);
		expect(below.map(({ name }) => name)).toEqual(['p2', 'p3']);
	});
});

describe('placeShownAt', () => {
	it('never tells a phone before the podium does, however many played or tied', () => {
		for (const standings of [
			...[1, 2, 3, 12].map(distinct),
			scores(9, 9),
			scores(9, 9, 5),
			scores(9, 7, 7, 7),
			scores(9, 9, 9, 1),
			scores(9, 5, 0),
			scores(9, 0)
		]) {
			const { blocks, below, rest } = podiumReveal(standings);
			for (const { place, score, at } of blocks)
				expect(placeShownAt(place, score)).toBeGreaterThanOrEqual(at + NAME_DELAY);
			for (const { place, score } of below.filter((entry) => entry.place > 2 || entry.score === 0))
				expect(placeShownAt(place, score)).toBeGreaterThanOrEqual(rest);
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
