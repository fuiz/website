/** Text without what people leave out when they search: capitals, accents, vowel marks. */
const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** Whether a title has every word of what is searched for, in any order. */
export function matchesSearch(title: string, term: string): boolean {
	const found = plain(title);
	return plain(term)
		.split(/\s+/)
		.every((word) => found.includes(word));
}

/** From this many on, looking for one by eye is slower than typing its name. */
export const SEARCHABLE = 13;
