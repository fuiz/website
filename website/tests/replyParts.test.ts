import { describe, expect, it } from 'bun:test';
import { placed, placedIn, replyParts, toMove } from '../src/lib/feedback/recap/replyParts';

const wrong = (...args: Parameters<typeof replyParts>) =>
	replyParts(...args)
		?.filter((part) => part.wrong)
		.map((part) => part.text);

describe('a past reply of several parts', () => {
	const choices = [
		{ text: 'Paris, France', correct: true },
		{ text: 'Paris', correct: false },
		{ text: 'Rome', correct: true },
		{ text: 'Oslo', correct: false }
	];

	it('has only the wrong picks wrong, commas or not', () => {
		expect(wrong('Oslo, Paris, France', 'Paris, France, Rome', choices)).toEqual(['Oslo']);
		expect(wrong('Paris, Rome, Paris, France', '', choices)).toEqual(['Paris']);
		const parts = replyParts('Rome, Oslo', 'Paris, France, Rome', choices);
		expect(parts?.map(({ text }) => text).join('')).toBe('Rome, Oslo');
	});

	it('is one reply when only one was picked or typed', () => {
		expect(replyParts('Paris, France', 'Rome', choices)).toBeUndefined();
		expect(replyParts('Oslo', 'Rome', choices)).toBeUndefined();
		expect(replyParts('Oslo', 'Rome', undefined)).toBeUndefined();
	});

	it('calls nothing wrong that may be right, when the choices are gone', () => {
		expect(wrong('Rome, Oslo', 'Paris, Rome', undefined)).toEqual([]);
		expect(replyParts('Oslo, Bern', 'Paris, Rome', undefined)).toBeUndefined();
	});
});

describe('a wrong order', () => {
	const places = (given: string, right: string) =>
		placedIn(given, right)?.map((item) => item.given);

	it('has every item where it should be, and where the player had it', () => {
		expect(placedIn('B → A → C', 'A → B → C')).toEqual([
			{ text: 'A', given: 1 },
			{ text: 'B', given: 0 },
			{ text: 'C', given: 2 }
		]);
	});

	it('counts an item that is there twice once for each', () => {
		expect(places('A → B → A', 'A → A → B')).toEqual([0, 2, 1]);
		expect(places('B → A → A', 'A → A → B')).toEqual([2, 1, 0]);
	});

	it('is none when the items are others, or not several', () => {
		expect(placed(['a', 'b'], ['a', 'c'])).toBeUndefined();
		expect(placed(['a'], ['a'])).toBeUndefined();
	});
});

describe('toMove', () => {
	const moved = (...given: number[]) => [
		...toMove(given.map((place) => ({ text: String(place), given: place })))
	];

	it('nothing in a right order', () => {
		expect(moved(0, 1, 2)).toEqual([]);
	});

	it('only the two that were put too early, not those they pushed down', () => {
		expect(moved(0, 2, 4, 1, 5, 6, 3)).toEqual([3, 6]);
	});

	it('the one that is far off', () => {
		expect(moved(3, 0, 1, 2)).toEqual([0]);
	});

	it('all but the middle of a reversed order, which is in its place', () => {
		expect(moved(2, 1, 0)).toEqual([0, 2]);
	});
});
