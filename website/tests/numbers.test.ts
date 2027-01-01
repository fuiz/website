import { afterEach, describe, expect, it } from 'bun:test';
import { formatNumber } from '../src/lib/language/numbers';
import { formatPercent } from '../src/lib/language/percent';
import { overwriteGetLocale } from '../src/lib/paraglide/runtime';

describe('formatNumber', () => {
	afterEach(() => overwriteGetLocale(() => 'en'));

	it('gives the languages Chrome lacks what their own rules say', () => {
		for (const locale of ['az', 'eu'] as const) {
			overwriteGetLocale(() => locale);
			for (const value of [0, 7, 1234.5, 1_234_567]) {
				expect(formatNumber(value)).toBe(value.toLocaleString(locale));
			}
			expect(formatPercent(0.725)).toBe(
				(0.725).toLocaleString(locale, { style: 'percent', maximumFractionDigits: 0 })
			);
		}
	});

	it('leaves the other languages alone', () => {
		overwriteGetLocale(() => 'en');
		expect(formatNumber(1234.5)).toBe('1,234.5');
		overwriteGetLocale(() => 'de');
		expect(formatNumber(1234)).toBe('1.234');
	});
});
