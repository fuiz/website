import { describe, expect, test } from 'bun:test';
import {
	formatSliderValue,
	isWithinTolerance,
	roundToStep,
	snapSliderValue
} from '../src/lib/game/sliderFormat';
import {
	draftFor,
	draftOrder,
	draftPicks,
	draftTexts
} from '../src/lib/question-types/common/player/draft';
import { buttonFor } from '../src/lib/question-types/common/player/numberKeys';

const visible = (text: string) => text.replace(/[\u2066-\u2069]/g, '');

describe('a draft', () => {
	const slide = { code: '123', player: 'a', index: 2, question: 'Q', phase: 'Order' };
	const kept = JSON.stringify({ ...slide, value: [1, 0] });

	test('comes back only for the question it was for', () => {
		expect(draftFor(kept, slide)).toEqual([1, 0]);
		expect(draftFor(kept, { ...slide, index: 3 })).toBeUndefined();
		expect(draftFor(kept, { ...slide, code: '9' })).toBeUndefined();
		expect(draftFor(kept, { ...slide, question: 'R' })).toBeUndefined();
		expect(draftFor(kept, { ...slide, player: 'b' })).toBeUndefined();
		expect(draftFor(null, slide)).toBeUndefined();
		expect(draftFor('{', slide)).toBeUndefined();
	});

	test('is dropped when it does not fit the choices', () => {
		expect(draftOrder([2, 0, 1], 3)).toEqual([2, 0, 1]);
		expect(draftOrder([2, 2, 1], 3)).toBeUndefined();
		expect(draftOrder([0, 1], 3)).toBeUndefined();
		expect(draftPicks([0, 5, 'x'], 3)).toEqual([0]);
		expect(draftTexts(['a', 'b'], 1)).toEqual(['a']);
		expect(draftTexts([], 1)).toBeUndefined();
		expect(draftTexts([1], 1)).toBeUndefined();
	});
});

describe('number keys', () => {
	test('go by what the buttons say, or else by their place', () => {
		const scale = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
		expect(buttonFor('0', scale)).toBe(0);
		expect(buttonFor('7', scale)).toBe(7);
		expect(buttonFor('0', scale.slice(1))).toBe(9);
		expect(buttonFor('6', ['1', '2', '3'])).toBe(-1);
		expect(buttonFor('2', ['Mars', 'Venus'])).toBe(1);
		expect(buttonFor('3', ['Mars', 'Venus'])).toBe(-1);
		expect(buttonFor('0', ['Mars', 'Venus'])).toBe(-1);
		expect(buttonFor('2', ['1988', '1990'])).toBe(1);
	});
});

describe('a slider whose steps start between whole numbers', () => {
	const range = { min: 0.5, max: 4.5, step: 1 };

	test('shows and sends the stop it is on', () => {
		expect(snapSliderValue(1.4, range)).toBe(1.5);
		expect(visible(formatSliderValue(1.5, range))).toBe('1.5');
	});

	test('names a tolerance finer than its steps, and no finer average', () => {
		const whole = { min: 0, max: 10, step: 1 };
		expect(visible(formatSliderValue(0.5, whole))).toBe('0.5');
		expect(roundToStep(3.333333, whole)).toBe(3);
		expect(visible(formatSliderValue(0.1 * 3, { min: 0, max: 1, step: 0.1 }))).toBe('0.3');
	});

	test('groups the digits of large numbers, but not of years', () => {
		const large = { min: -20_000, max: 1_000_000, step: 1 };
		expect(visible(formatSliderValue(1_000_000, large))).toBe('1,000,000');
		expect(visible(formatSliderValue(1969, large))).toBe('1969');
		expect(visible(formatSliderValue(-0, large))).toBe('0');
	});

	test('scores what the server scores', () => {
		const tenths = { min: 0, max: 5, step: 0.1 };
		expect(isWithinTolerance(0.1 * 23, 2.3, 0, tenths)).toBe(true);
		expect(isWithinTolerance(2.4, 2.3, 0, tenths)).toBe(false);
	});
});
