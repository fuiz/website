import { describe, expect, test } from 'bun:test';
import { nearestPoint } from '../src/lib/animation/openFrom';

const button = { left: 200, top: 300, width: 40, height: 40 };

describe('the point a popover grows from', () => {
	test('is under its button when it opened below', () => {
		const popover = { left: 40, top: 350, width: 200, height: 100 };
		expect(nearestPoint(popover, button)).toEqual({ x: 180, y: 0 });
	});

	test('is at its bottom when there was only room above', () => {
		const popover = { left: 200, top: 190, width: 200, height: 100 };
		expect(nearestPoint(popover, button)).toEqual({ x: 20, y: 100 });
	});

	test('never lies outside of it', () => {
		const popover = { left: 260, top: 280, width: 100, height: 100 };
		expect(nearestPoint(popover, button)).toEqual({ x: 0, y: 40 });
	});
});
