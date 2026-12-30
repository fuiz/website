import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readArticle } from '../src/lib/help/readArticle';
import { searchHelp } from '../src/lib/help/search';

const pages = join(import.meta.dir, '../src/routes/[[locale]]/help');
const written = readdirSync(pages, { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map(({ name }) => name)
	.toSorted();

const source = (page: string) => readFileSync(join(pages, page, '+page.svelte'), 'utf8');

test('every page of the help is in the list, and everything in the list has a page', () => {
	const list = readFileSync(join(import.meta.dir, '../src/lib/help/topics.ts'), 'utf8');
	const listed = [...list.matchAll(/slug: '([^']+)'/g)].map(([, slug]) => slug).toSorted();
	expect(listed).toEqual(written);
});

test('each page goes by the name of its folder, and only refers to pages that exist', () => {
	for (const page of written) {
		const text = source(page);
		expect(text).toContain(`slug="${page}"`);
		for (const [, to] of text.matchAll(/to="\/help\/([\w-]+)/g)) expect(written).toContain(to);
	}
});

const said = {
	message: (key: string) => key.replaceAll('_', ' '),
	english: (key: string) => key.replaceAll('_', ' '),
	kind: (key: string) => ({ name: key.replaceAll('-', ' '), english: key.replaceAll('-', ' ') }),
	// Whatever else there is, so that this only looks at what is written
	others: new Proxy({}, { get: () => '7' })
};
const topicsFile = readFileSync(join(import.meta.dir, '../src/lib/help/topics.ts'), 'utf8');
const articles = [
	...topicsFile.matchAll(/title: '([^']+)',[^}]*?slug: '([^']+)',\s*words:\s*'([^']+)'/g)
].map(([, title, slug, words]) => ({
	slug,
	title,
	words,
	parts: readArticle(source(slug), said)
}));

test('every part of an article has words, and a place of its own', () => {
	expect(articles.map(({ slug }) => slug).toSorted()).toEqual(written);
	for (const { parts } of articles) {
		const ids = parts.slice(1).map(({ id }) => id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const { text } of parts) expect(text).not.toMatch(/[{}<>]/);
		expect(parts[0].text).not.toBe('');
	}
});

test('what people ask leads to where it is explained', () => {
	const first = (term: string) => {
		const [found] = searchHelp(articles, term);
		return found && [found.slug, found.id].filter(Boolean).join('#');
	};
	expect(first('teams')).toBe('teams');
	expect(first('how do i host a game')).toBe('host');
	expect(first('hosting')).toBe('host');
	expect(first('kahoot')).toBe('spreadsheets#import-from-kahoot-quizizz-blooket-or-gimkit');
	expect(first('google drive')).toBe('saving#back-up-to-google-drive');
	expect(first('unlimited time')).toBe('settings#unlimited-time');
	expect(first('lost my quiz')).toBe('saving');
	expect(first('photo')).toBe('pictures');
	expect(first('latex')).toBe('editing');
	expect(first('firewall')).toBe('problems');
	expect(first('name taken')).toBe('join');
	expect(first('screen reader')).toBe('accessibility#screen-readers');
	expect(first('music')).toBe('host#music');
	expect(first('leaderboard')).toBe('settings#leaderboard');
	expect(first('undo')).toBe('editing#undo-a-change');
	expect(first('gdpr')).toBe('player-data');
	expect(first('import excel')).toBe('spreadsheets');
	expect(first('word cloud')).toBe('questions#word-cloud');
	expect(first('team leaves')).toBe('teams#if-a-player-comes-late-or-leaves');
	// with a slip
	expect(first('piont')).toStartWith('points');
	expect(first('spredsheet')).toStartWith('spreadsheets');
	expect(first('xylophone')).toBeUndefined();
	expect(searchHelp(articles, ' ')).toEqual([]);
});

/** The rules of src/lib/help/README.md that can be counted. */
describe('how the articles are written', () => {
	const count = (text: string) => text.split(' ').length;
	const each = articles.flatMap(({ slug, parts }) =>
		parts.map((part) => ({ ...part, at: `${slug}#${part.id ?? ''}` }))
	);
	const broken = (is: (part: (typeof each)[number]) => unknown) =>
		each.filter(is).map(({ at }) => at);

	test('they are short', () => {
		for (const { slug, parts } of articles) {
			const words = parts
				.slice(1)
				.reduce((sum, { title = '', text }) => sum + count(`${title} ${text}`), 0);
			expect(`${slug}: ${words <= 350}`).toBe(`${slug}: true`);
		}
		const sentences = each.flatMap(({ at, text }) =>
			text.split(/(?<=[.:]) /).map((sentence) => ({ at, sentence }))
		);
		expect(sentences.filter(({ sentence }) => count(sentence) > 25)).toEqual([]);
	});

	test('headings say what they are about', () => {
		expect(
			broken(({ title }) => title && /\b(it|its|them|this|that)\b|\bone$|\?/i.test(title))
		).toEqual([]);
		// and so do their addresses
		for (const page of written) {
			for (const [, id, title] of source(page).matchAll(/<h2 id="([^"]+)">([^<]+)</g)) {
				const words = title.toLowerCase().match(/[a-z]+/g) ?? [];
				expect(id).toBe(words.join('-'));
			}
		}
	});

	test('no filler, and no directions that differ on a phone', () => {
		const forbidden =
			/\b(please|simply|just|easy|easily|click|here|above|below|will|won’t|let’s|participants?|fuizz?es)\b|!/i;
		expect(broken(({ text }) => forbidden.test(text))).toEqual([]);
	});

	test('links to a part of an article go somewhere', () => {
		const all = written.map((page) => source(page)).join('');
		for (const [, slug, id] of all.matchAll(/to="\/help\/([\w-]+)#([\w-]+)"/g)) {
			expect(each.map(({ at }) => at)).toContain(`${slug}#${id}`);
		}
	});
});
