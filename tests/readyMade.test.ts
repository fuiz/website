import { describe, expect, test } from 'bun:test';
import { picksFor } from '$lib/landing/readyMade';
import { locales } from '$lib/paraglide/runtime';

describe('quizzes picked for the main page', () => {
	test('every language has three, no two the same', () => {
		for (const locale of locales) expect(new Set(picksFor(locale).ids).size).toBe(3);
	});

	test('no language is shown the quizzes of another by mistake', () => {
		const own = locales.map(picksFor).filter(({ translated }) => translated);
		expect(new Set(own.flatMap(({ ids }) => ids)).size).toBe(own.length * 3);
	});

	test('what the library has nothing for gets the English ones', () => {
		expect(picksFor('eu')).toEqual({ ids: picksFor('en').ids, translated: false });
	});
});
