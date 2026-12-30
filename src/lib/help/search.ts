import { plain } from '$lib/titleSearch';
import type { Part } from './readArticle';

export type Article = { slug: string; title: string; words: string; parts: Part[] };

export type Found = { slug: string; id?: string; title: string; article: string; text: string };

/** Words of a question that say nothing of what it is about */
const EMPTY = new Set(
	'a about an and are be can do does for from get have how i if in is it me my of on or so that the there this to use want was we what when where which who why will with you your'.split(
		' '
	)
);

const MOST = 8;

/** With this many good ones, those that only mention it are left out */
const ENOUGH = 3;

const wordsOf = (text: string) => plain(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** So that "latex" isn't a form of "late" */
const ENDINGS = /^(s|es|d|ed|r|er|ers|n|ing)$/;

/** Whether a word is the one looked for, or begins with it, or is another form of it: "hosting", "host" */
const isForm = (word: string, looked: string) =>
	word.startsWith(looked) ||
	(word.length >= 4 && looked.startsWith(word) && ENDINGS.test(looked.slice(word.length)));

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
	for (const sentence of text.split(/(?<=[.:]) /)) {
		const count = has(sentence);
		if (count <= most) continue;
		best = sentence;
		most = count;
	}
	return best;
}

/** The parts of the articles that have every word that is looked for, the best of them first */
export function searchHelp(articles: Article[], term: string): Found[] {
	const typed = wordsOf(term);
	const about = typed.filter((word) => !EMPTY.has(word));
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

	const found = find(isForm);
	return found.length
		? found
		: find((word, looked) =>
				[word, word.slice(0, looked.length)].some(
					(one) => isForm(one, looked) || isSlip(one, looked)
				)
			);
}
