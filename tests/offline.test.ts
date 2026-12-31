import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataFor, filesIn, inLanguage, isLocal, pathOf } from '../src/lib/offline/fallback';

const locales = ['en', 'de', 'ar', 'pt-br'];

describe('without a connection', () => {
	test('the language is told apart from the page', () => {
		expect(pathOf('/de/quiz/3/edit', locales)).toEqual({
			locale: 'de',
			path: '/quiz/3/edit',
			isData: false
		});
		expect(pathOf('/pt-br/__data.json', locales)).toEqual({
			locale: 'pt-br',
			path: '/',
			isData: true
		});
		expect(pathOf('/', locales).path).toBe('/');
		expect(pathOf('/define', locales)).toEqual({
			locale: undefined,
			path: '/define',
			isData: false
		});
	});

	test('pages about what is saved here open, and no others', () => {
		for (const path of ['/create', '/quiz/12', '/quiz/12/practice', '/reports', '/reports/4']) {
			expect(isLocal(path)).toBe(true);
			expect(dataFor(path, 'de', 'the layout')).toEqual({
				type: 'data',
				nodes: [null, 'the layout', null]
			});
		}
		for (const path of ['/library', '/play', '/publish', '/quiz/abc', '/library/public/3']) {
			expect(isLocal(path)).toBe(false);
			expect(dataFor(path, 'de', 'the layout')).toBeUndefined();
		}
	});

	test('the main page leads to the quizzes, in the same language', () => {
		expect(dataFor('/', 'de', null)).toEqual({ type: 'redirect', location: '/de/create' });
		expect(dataFor('/', undefined, null)).toEqual({ type: 'redirect', location: '/create' });
	});

	test('the page is in the language of its address', () => {
		const app = readFileSync(join(import.meta.dir, '../src/app.html'), 'utf8');
		const english = app
			.replace('%paraglide.lang%', 'en')
			.replace('%paraglide.textDirection%', 'ltr');
		// and all else about it stays as it is
		expect(inLanguage(english, 'ar')).toBe(
			app.replace('%paraglide.lang%', 'ar').replace('%paraglide.textDirection%', 'rtl')
		);
	});

	test('the files of a page are found', () => {
		const html =
			'<link href="/_app/immutable/assets/0.a-B_c.css"><script>import("/_app/immutable/entry/start.x1.js")</script>';
		expect(filesIn(html)).toEqual([
			'/_app/immutable/assets/0.a-B_c.css',
			'/_app/immutable/entry/start.x1.js'
		]);
	});
});
