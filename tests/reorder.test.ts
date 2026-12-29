import { describe, expect, test } from 'bun:test';
import { moved, placeOf, stepsAside } from '$lib/question-types/order/player/reorder';

const slots = [
	{ top: 0, height: 40 },
	{ top: 50, height: 40 },
	{ top: 100, height: 120 },
	{ top: 230, height: 40 }
];

describe('ranking by dragging', () => {
	test('moves an item down and up', () => {
		expect(moved(['a', 'b', 'c', 'd'], 0, 3)).toEqual(['b', 'c', 'd', 'a']);
		expect(moved(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
		expect(moved(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
	});

	test('takes the place of the item under it', () => {
		expect(placeOf(slots, 0, 0)).toBe(0);
		expect(placeOf(slots, 0, 20)).toBe(0);
		expect(placeOf(slots, 0, 50)).toBe(1);
		expect(placeOf(slots, 0, 230)).toBe(3);
		expect(placeOf(slots, 3, -230)).toBe(0);
		expect(placeOf(slots, 3, -80)).toBe(2);
	});

	test('stays in the list however far it is dragged', () => {
		expect(placeOf(slots, 1, 9999)).toBe(3);
		expect(placeOf(slots, 1, -9999)).toBe(0);
	});

	test('the others make room for it', () => {
		expect(stepsAside(slots, 0, 2)).toEqual([0, -50, -50, 0]);
		expect(stepsAside(slots, 2, 0)).toEqual([130, 130, 0, 0]);
		expect(stepsAside(slots, 1, 1)).toEqual([0, 0, 0, 0]);
	});
});
