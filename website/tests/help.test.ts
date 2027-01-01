import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import settings from '../project.inlang/settings.json';
import { type LookUp, partsOf, readArticle } from '../src/lib/help/article';
import { searchHelp } from '../src/lib/help/search';

const help = join(import.meta.dir, '../src/lib/help');
const source = (page: string, locale = 'en') =>
	readFileSync(join(help, 'articles', locale, `${page}.md`), 'utf8');
const topicsFile = readFileSync(join(help, 'topics.ts'), 'utf8');
const listed = [...topicsFile.matchAll(/slug: '([^']+)'/g)].map(([, slug]) => slug);

/** A button by the key of its message, and whatever else there is by a number */
const byKey: LookUp = (key) =>
	/^(address|max_|points_\d)/.test(key) ? '7' : key.replace('kind:', '').replaceAll(/[_-]/g, ' ');
/** With the messages as they are, in one language */
const messagesOf = (locale: string): LookUp => {
	const own = JSON.parse(
		readFileSync(join(import.meta.dir, `../../messages/${locale}.json`), 'utf8')
	);
	return (key, inputs, english) =>
		!english && typeof own[key] === 'string'
			? own[key].replace(/\{(\w+)\}/g, (_: string, name: string) => inputs[name])
			: byKey(key, inputs, true);
};
const articlesIn = (locale: string, lookUp: LookUp) =>
	listed.map((slug) => {
		const article = readArticle(source(slug, locale), lookUp);
		const { title, words } = article.fields;
		return { slug, title, words, blocks: article.blocks, parts: partsOf(article) };
	});
const articles = articlesIn('en', byKey);
const emptyIn = (locale: string) =>
	readArticle(source('index', locale), byKey).fields.empty.split(' ');
const search = (term: string) => searchHelp(articles, term, emptyIn('en'));

/** What a translation has to have as well: everything that isn't words */
const bonesOf = (text: string) => {
	const { fields, blocks } = readArticle(text, byKey);
	return {
		fields: Object.keys(fields),
		blocks: blocks.map((block) =>
			block.kind === 'entries'
				? block.entries.map(({ id }) => id)
				: block.kind === 'list'
					? block.items.length
					: [block.kind, 'id' in block && block.id, 'name' in block && block.name]
		),
		links: [...text.matchAll(/\]\(([^)]+)\)/g)].map(([, to]) => to).toSorted(),
		buttons: [...text.matchAll(/(\*\*)?\{[^}]+\}(\*\*)?/g)].map(([all]) => all).toSorted(),
		code: [...text.matchAll(/`[^`]+`/g)].map(([all]) => all).toSorted()
	};
};

describe.each(settings.locales)('the help in %s', (locale) => {
	test('has the same articles as in English, with the same parts, links and buttons', () => {
		const written = readdirSync(join(help, 'articles', locale)).toSorted();
		expect(written).toEqual([...listed, 'index'].map((slug) => `${slug}.md`).toSorted());
		for (const page of [...listed, 'index']) {
			expect({ page, ...bonesOf(source(page, locale)) }).toEqual({
				page,
				...bonesOf(source(page))
			});
		}
	});

	test('calls an article by its title in links to it', () => {
		const titleOf = (slug: string, of: string) => /^title: (.+)$/m.exec(source(slug, of))?.[1];
		const linksOf = (text: string) => [...text.matchAll(/\[([^\]]+)\]\(\/help\/([\w-]+)\)/g)];
		for (const page of listed) {
			for (const [, text, to] of linksOf(source(page))) {
				if (text !== titleOf(to, 'en')) continue;
				const named = linksOf(source(page, locale)).filter(([, , slug]) => slug === to);
				expect(named.map(([, its]) => its)).toContain(titleOf(to, locale) as string);
			}
		}
	});

	test('is all in words, and can be found by its titles', () => {
		const own = articlesIn(locale, messagesOf(locale));
		for (const { slug, title, parts } of own) {
			for (const { text } of parts) {
				expect(text).not.toMatch(/[{}<>`]|\*\*|\]\(/);
			}
			const found = searchHelp(own, title, emptyIn(locale)).map((one) => one.slug);
			expect(found).toContain(slug);
		}
	});
});

test('buttons are always by their messages, and every picture is there', () => {
	const pictures = readdirSync(join(help, 'pictures'));
	for (const { slug, blocks } of articles) {
		for (const [, bold] of source(slug).matchAll(/\*\*([^*]+)\*\*/g)) {
			expect(bold).toMatch(/^\{[^}]+\}$/);
		}
		for (const block of blocks) {
			if (block.kind === 'picture') expect(pictures).toContain(`${block.name}.svelte`);
		}
	}
});

test('every part of an article has words, and a place of its own', () => {
	for (const { parts } of articles) {
		const ids = parts.slice(1).map(({ id }) => id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const { text } of parts) expect(text).not.toMatch(/[{}<>]/);
		expect(parts[0].text).not.toBe('');
	}
});

test('what people ask leads to where it is explained', () => {
	const first = (term: string) => {
		const [found] = search(term);
		return found && [found.slug, found.id].filter(Boolean).join('#');
	};
	expect(first('teams')).toBe('teams');
	expect(first('how do i host a game')).toBe('host');
	expect(first('hosting')).toBe('host');
	expect(first('kahoot')).toBe('spreadsheets#import-from-kahoot-quizizz-blooket-or-gimkit');
	expect(first('google drive')).toBe('saving#back-up-to-google-drive-or-onedrive');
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
	expect(search(' ')).toEqual([]);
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
		for (const page of listed) {
			for (const [, title, id] of source(page).matchAll(/^## (.+) \{#([\w-]+)\}$/gm)) {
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
		const all = listed.map((page) => source(page)).join('');
		for (const [, slug, id] of all.matchAll(/\]\(\/help\/([\w-]+)#([\w-]+)\)/g)) {
			expect(each.map(({ at }) => at)).toContain(`${slug}#${id}`);
		}
	});
});
