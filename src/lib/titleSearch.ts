/** Letters people type another way, that aren't just another letter with an accent */
const ALIKE: Record<string, string> = {
	ß: 'ss',
	ł: 'l',
	ı: 'i',
	ø: 'o',
	æ: 'ae',
	œ: 'oe',
	'’': "'",
	'‘': "'",
	// The Arabic letter stretcher, and letters that end words in two ways
	'\u0640': '',
	'\u0649': '\u064A',
	'\u06CC': '\u064A',
	'\u06A9': '\u0643',
	'\u0629': '\u0647'
};
const LETTERS = new RegExp(`[${Object.keys(ALIKE).join('')}]`, 'gu');

/** Text without what people leave out when they search: capitals, accents, vowel marks. */
export const plain = (text: string) =>
	text
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(LETTERS, (letter) => ALIKE[letter]);

/** Whether a title has every word of what is searched for, in any order. */
export function matchesSearch(title: string, term: string): boolean {
	const found = plain(title);
	return plain(term)
		.split(/\s+/)
		.every((word) => found.includes(word));
}

/** From this many on, looking for one by eye is slower than typing its name. */
export const SEARCHABLE = 13;
