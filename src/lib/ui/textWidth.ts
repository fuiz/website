/** Written without spaces, and broken between any two characters, which are as wide as two letters. */
const CJK =
	'\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\u3000-\\u303F\\uFF00-\\uFF60';
/** Written without spaces, and broken between words that only a dictionary can tell apart. */
const UNSPACED = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

const WIDE = new RegExp(`[${CJK}\\p{Extended_Pictographic}\\p{Regional_Indicator}]`, 'u');
const CJK_OR_REST = new RegExp(`[${CJK}]|[^${CJK}]+`, 'gu');

const canSegment = typeof Intl.Segmenter === 'function';
const characters = canSegment ? new Intl.Segmenter() : undefined;
const words = canSegment ? new Intl.Segmenter('th', { granularity: 'word' }) : undefined;

/** About how many letters wide a text is: marks over a letter take no room, and an emoji is one sign. */
export function letters(text: string): number {
	const signs = characters
		? Array.from(characters.segment(text), ({ segment }) => segment)
		: Array.from(text.replace(/[\p{M}\u200D]/gu, ''));
	return signs.reduce((sum, sign) => sum + (WIDE.test(sign) ? 2 : 1), 0);
}

function unbreakable(text: string): string[] {
	return (text.match(CJK_OR_REST) ?? []).flatMap((part) =>
		words && UNSPACED.test(part)
			? Array.from(words.segment(part), ({ segment }) => segment)
			: [part]
	);
}

/** How many letters wide the longest part of a text is that a line can't be broken in. */
export const longestWord = (text: string): number =>
	Math.max(1, ...text.split(/\s+/).flatMap(unbreakable).map(letters));

/** The same for text that is better kept whole wherever it has no spaces, like a word in a cloud. */
export const longestRun = (text: string): number => Math.max(1, ...text.split(/\s+/).map(letters));
