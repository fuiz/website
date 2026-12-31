import { describe, expect, test } from 'bun:test';
import { besideButton, nearestPoint } from '../src/lib/animation/openFrom';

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

describe('where a popover goes when the styles cannot place it', () => {
	const size = { width: 200, height: 100 };
	const screen = { width: 800, height: 600 };

	test('is under its button, from the same edge', () => {
		expect(besideButton(size, button, screen)).toEqual({ left: 200, top: 340 });
	});

	test('ends at its button near the far edge of the window', () => {
		expect(besideButton(size, { ...button, left: 740 }, screen)).toEqual({ left: 580, top: 340 });
	});

	test('is over a button at the bottom of the window', () => {
		expect(besideButton(size, { ...button, top: 540 }, screen)).toEqual({ left: 200, top: 440 });
	});

	test('is over and centred on the button when asked, if there is room', () => {
		const wish = { above: true, centred: true };
		expect(besideButton(size, button, screen, wish)).toEqual({ left: 120, top: 200 });
		expect(besideButton(size, { ...button, top: 20 }, screen, wish)).toEqual({
			left: 120,
			top: 60
		});
	});

	test('never leaves the window', () => {
		expect(besideButton({ width: 300, height: 700 }, button, { width: 320, height: 600 })).toEqual({
			left: 0,
			top: 0
		});
	});
});
