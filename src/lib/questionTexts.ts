/** What people read in a question, leaving out pictures and settings */
const TEXTS = new Set(['title', 'body', 'Text', 'text']);
const LISTS = new Set(['answers', 'content']);

function collect(value: unknown, into: string[]) {
	if (typeof value === 'string') into.push(value);
	else if (Array.isArray(value)) for (const item of value) collect(item, into);
	else if (value && typeof value === 'object') {
		for (const [key, inner] of Object.entries(value)) {
			if (TEXTS.has(key) ? typeof inner === 'string' : LISTS.has(key)) collect(inner, into);
		}
	}
}

/** The texts of each question: what it asks, then its answers */
export function questionTexts(config: { slides: object[] }): string[][] {
	return config.slides.map((slide) => {
		const texts: string[] = [];
		// A slide is an object with its type as the only key
		for (const body of Object.values(slide)) collect(body, texts);
		return texts.map((text) => text.trim()).filter(Boolean);
	});
}

const plain = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** The same for two questions that ask the same with the same answers, in any order */
export const sameQuestion = (texts: string[]) => texts.map(plain).sort().join('\n');
