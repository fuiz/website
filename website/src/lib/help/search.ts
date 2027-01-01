import { plain } from '$lib/text/titleSearch';
import type { Part } from './article';

export type Article = { slug: string; title: string; words: string; parts: Part[] };

export type Found = { slug: string; id?: string; title: string; article: string; text: string };

const MOST = 8;

/** With this many good ones, those that only mention it are left out */
const ENOUGH = 3;

const CHINESE = /\p{Script=Han}/u;

/** Chinese has no spaces between words. Old browsers can't tell them apart, and get every sign. */
const segmenter =
	typeof Intl.Segmenter === 'function'
		? new Intl.Segmenter('zh', { granularity: 'word' })
		: undefined;
const apart = (text: string): string[] =>
	segmenter ? [...segmenter.segment(text)].map(({ segment }) => segment) : [...text];

const wordsOf = (text: string): string[] =>
	(plain(text).match(/[\p{L}\p{N}]+/gu) ?? []).flatMap((word) => {
		if (CHINESE.test(word)) return apart(word);
		// "the" is written on the word in Arabic, which people leave out
		return word.length > 4 && word.startsWith('ال') ? word.slice(2) : word;
	});

/** So that "latex" isn't a form of "late" */
const ENDINGS = /^(s|es|d|ed|r|er|ers|n|ing)$/;

/** Whether a word is the one looked for, or begins with it, or is another form of it: "hosting", "host" */
const isForm = (word: string, looked: string) =>
	word.startsWith(looked) ||
	(word.length >= 4 && looked.startsWith(word) && ENDINGS.test(looked.slice(word.length)));

/** Whether both begin alike and only end another way, as words do in most languages: "drużyna", "drużyny" */
function isKin(word: string, looked: string): boolean {
	let same = 0;
	while (same < word.length && word[same] === looked[same]) same++;
	return same >= 4 && word.length - same <= 3 && looked.length - same <= 3;
}

/** Whether a word has one letter wrong, too many, missing, or two of them switched */
function isSlip(word: string, looked: string): boolean {
	if (looked.length < 4 || Math.abs(word.length - looked.length) > 1) return false;
	let start = 0;
	while (start < word.length && word[start] === looked[start]) start++;
	let end = 0;
	while (
		end < Math.min(word.length, looked.length) - start &&
		word.at(-1 - end) === looked.at(-1 - end)
	) {
		end++;
	}
	const left = word.slice(start, word.length - end);
	const right = looked.slice(start, looked.length - end);
	if (left.length <= 1 && right.length <= 1) return true;
	return left.length === 2 && right === left[1] + left[0];
}

/** The sentence that has the most of what is looked for, or the first */
function telling(text: string, has: (sentence: string) => number): string {
	let best = '';
	let most = -1;
	for (const sentence of text.split(/(?<=[.:。：؟]) |(?<=[。：])/)) {
		const count = has(sentence);
		if (count <= most) continue;
		best = sentence;
		most = count;
	}
	return best;
}

/** The parts of the articles that have every word that is looked for, the best of them first */
export function searchHelp(articles: Article[], term: string, emptyWords: string[]): Found[] {
	const empty = new Set(emptyWords.flatMap(wordsOf));
	const typed = wordsOf(term);
	const about = typed.filter((word) => !empty.has(word));
	const looked = about.length ? about : typed;
	if (!looked.length) return [];

	const find = (is: (word: string, looked: string) => boolean): Found[] => {
		const scored: { found: Found; score: number }[] = [];
		for (const { slug, title: article, words, parts } of articles) {
			for (const { id, title, also = '', text } of parts) {
				// The article itself goes by its own title, and by what else people call it
				const places: [string[], number][] = [
					[wordsOf(title ?? article), 6],
					[wordsOf(also), 5],
					[id ? [] : wordsOf(words), 4],
					[id ? wordsOf(article) : [], 2],
					[wordsOf(text), 1]
				];
				// All about it comes before a mention of it elsewhere
				let score = id ? 0 : 1;
				let own = false;
				/** Whether some of it is only in the text, which is then what to show */
				let inText = false;
				const hasAll = looked.every((word) => {
					const at = places.findIndex(([its]) => its.some((one) => is(one, word)));
					if (at === -1) return false;
					score += places[at][1];
					// Not every part of the article about teams, only as "teams" is in its title
					if (at !== 3) own = true;
					if (at === 4) inText = true;
					return true;
				});
				if (!hasAll || !own) continue;
				// Of the article itself, its description
				const said = !id
					? text
					: telling(text, (sentence) => {
							// The first sentence is the answer to the title
							if (!inText) return 0;
							const its = wordsOf(sentence);
							return looked.filter((word) => its.some((one) => is(one, word))).length;
						});
				scored.push({
					found: { slug, id, title: title ?? article, article, text: said },
					score
				});
			}
		}
		const ordered = scored.toSorted((a, b) => b.score - a.score);
		const good = ordered.filter(({ score }) => score * 3 >= ordered[0].score);
		return (good.length >= ENOUGH ? good : ordered).slice(0, MOST).map(({ found }) => found);
	};

	/** The first way of being alike that finds anything */
	for (const is of [
		isForm,
		(word: string, looked: string) => isForm(word, looked) || isKin(word, looked),
		(word: string, looked: string) =>
			[word, word.slice(0, looked.length)].some((one) => isForm(one, looked) || isSlip(one, looked))
	]) {
		const found = find(is);
		if (found.length) return found;
	}
	return [];
}
