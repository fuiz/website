import { afterEach, describe, expect, it } from 'bun:test';
import { dateFormatter } from '../src/lib/language/dates';
import { overwriteGetLocale } from '../src/lib/paraglide/runtime';

describe('dateFormatter', () => {
	afterEach(() => overwriteGetLocale(() => 'en'));
	const day = new Date(2025, 11, 17, 11, 33);
	const inLanguage = (locale: 'en' | 'az' | 'eu', options: Intl.DateTimeFormatOptions) => {
		overwriteGetLocale(() => locale);
		return dateFormatter(options).format(day);
	};

	it('writes Azerbaijani and Basque dates in figures', () => {
		expect(inLanguage('az', { month: 'short', day: 'numeric' })).toBe('17.12.2025');
		expect(inLanguage('az', { dateStyle: 'medium', timeStyle: 'short' })).toBe('17.12.2025, 11:33');
		expect(inLanguage('eu', { dateStyle: 'medium', timeStyle: 'short' })).toBe('2025/12/17 11:33');
	});

	it('leaves the other languages as asked', () => {
		expect(inLanguage('en', { month: 'short', day: 'numeric' })).toBe('Dec 17');
	});
});
