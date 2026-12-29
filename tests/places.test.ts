import { describe, expect, test } from 'bun:test';
import {
	backTo,
	delayOf,
	isInView,
	Named,
	type Place,
	seenSize
} from '../src/lib/animation/places';

const place = (over: Partial<Place> = {}): Place => ({
	x: 100,
	y: 100,
	width: 40,
	height: 20,
	fontSize: 10,
	opacity: 1,
	background: 'none',
	...over
});

describe('where things are seen', () => {
	test('a picture is measured without the empty room around it', () => {
		const natural = { width: 300, height: 200 };
		expect(seenSize({ width: 900, height: 200 }, natural)).toEqual({ width: 300, height: 200 });
		expect(seenSize({ width: 150, height: 500 }, natural)).toEqual({ width: 150, height: 100 });
	});

	test('a picture still loading is as large as its box', () => {
		const box = { width: 90, height: 20 };
		expect(seenSize(box, undefined)).toEqual(box);
		expect(seenSize(box, { width: 0, height: 0 })).toEqual(box);
	});

	test('what is out of sight is left out', () => {
		const view = { width: 200, height: 200 };
		expect(isInView(place(), view)).toBe(true);
		expect(isInView(place({ y: -5 }), view)).toBe(true);
		expect(isInView(place({ y: -11 }), view)).toBe(false);
		expect(isInView(place({ x: 221 }), view)).toBe(false);
	});
});

describe('going from place to place', () => {
	test('what stays put does not move', () => {
		expect(backTo(place(), place({ x: 100.4 }), 'text')).toBeUndefined();
	});

	test('text scales with its letters, however wide its box', () => {
		expect(backTo(place({ fontSize: 20, height: 40 }), place({ width: 400, y: 50 }), 'text')).toBe(
			'translate(0px, 50px) scale(2, 2)'
		);
	});

	test('text broken into other lines only moves', () => {
		const onThree = place({ fontSize: 10, height: 45 });
		const onTwo = place({ fontSize: 8, height: 24, y: 50 });
		expect(backTo(onThree, onTwo, 'text')).toBe('translate(0px, 50px) scale(1, 1)');
	});

	test('a button only moves, whatever the size of its text', () => {
		expect(backTo(place({ fontSize: 20 }), place(), 'nothing')).toBeUndefined();
	});

	test('a picture keeps its shape, and a bar does not', () => {
		const from = place({ width: 80, height: 80 });
		expect(backTo(from, place(), 'picture')).toBe('translate(0px, 0px) scale(2, 2)');
		expect(backTo(from, place(), 'box')).toBe('translate(0px, 0px) scale(2, 4)');
	});
});

test('things of one name are told apart by their order', () => {
	const named = new Named<number>();
	named.add('Zoo', 1);
	named.add('Zoo', 2);
	expect([named.take('Zoo'), named.take('Zoo'), named.take('Zoo')]).toEqual([1, 2, undefined]);
	expect(named.take('Park')).toBeUndefined();
});

test('many things in a row do not keep anyone waiting', () => {
	expect(delayOf('')).toBe(40);
	expect(delayOf('300')).toBe(delayOf('6'));
	expect(delayOf('300')).toBeLessThanOrEqual(250);
});
