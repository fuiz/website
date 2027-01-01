import { afterEach, describe, expect, it } from 'bun:test';
import { formatPercent } from '../src/lib/language/percent';
import { overwriteGetLocale } from '../src/lib/paraglide/runtime';

describe('formatPercent', () => {
	afterEach(() => overwriteGetLocale(() => 'en'));

	it('puts the sign where each language has it', () => {
		overwriteGetLocale(() => 'en');
		expect(formatPercent(0.725)).toBe('73%');
		overwriteGetLocale(() => 'fr');
		expect(formatPercent(1)).toMatch(/^100\s%$/);
		overwriteGetLocale(() => 'eu');
		expect(formatPercent(0.5)).toMatch(/^%\s50$/);
	});
});
