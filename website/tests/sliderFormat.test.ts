import { describe, expect, test } from 'bun:test';
import { formatSliderValue } from '../src/lib/game/sliderFormat';

const range = { min: -100, max: 100, step: 1 };
/** Without the invisible characters that keep a value in one piece. */
const visible = (text: string) => text.replace(/[\u2066-\u2069]/g, '');

describe('formatSliderValue', () => {
	test('puts a space before a unit in letters only', () => {
		expect(visible(formatSliderValue(20, range, 'km'))).toBe('20\u00a0km');
		expect(visible(formatSliderValue(20, range, '%'))).toBe('20%');
		expect(visible(formatSliderValue(20, range, '°C'))).toBe('20°C');
		expect(visible(formatSliderValue(20, range))).toBe('20');
	});

	test('keeps the minus sign in front of the number in right-to-left text', () => {
		expect(formatSliderValue(-40, range, 'km')).toContain('\u2066-40\u2069');
	});
});
