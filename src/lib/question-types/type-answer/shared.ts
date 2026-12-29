const INVISIBLE =
	/[\u00AD\u061C\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF]|\u034F|(?!\s)\p{Cc}/gu;

/**
 * What a typed answer is compared by, the same way the server does it (`plain` in its `text.rs`):
 * phones type the curly apostrophe and most keyboards the straight one, so they count as the same.
 * So do the dashes, an accent typed after its letter, and any amount of space. What shows nothing
 * is left out.
 */
export function answerKey(text: string, caseSensitive: boolean): string {
	const plain = text
		.normalize('NFC')
		.replace(INVISIBLE, '')
		// These two shape emoji and Arabic or Indic letters, but show nothing after a Latin one
		.replace(/(^|[^\u200C\u200D])[\u200C\u200D]+/gu, (joined, before: string) =>
			before >= '\u0590' ? joined : before
		)
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
		.replace(/[\u2018\u2019\u02BC]/g, "'");
	return caseSensitive ? plain : plain.toLowerCase();
}

export function isTypedAnswerCorrect(
	typed: string | undefined,
	answers: string[] | undefined,
	caseSensitive: boolean
): boolean {
	if (typed === undefined || answers === undefined) return false;
	const key = answerKey(typed, caseSensitive);
	return answers.some((answer) => answerKey(answer, caseSensitive) === key);
}

/**
 * The first two answers of which one is enough, as in "Paris" and "paris". The very same twice is
 * pointed out as a mistake elsewhere.
 */
export function answersAlike(
	answers: string[],
	caseSensitive: boolean
): [string, string] | undefined {
	const seen = new Map<string, string>();
	for (const answer of answers) {
		const text = answer.trim();
		const key = answerKey(text, caseSensitive);
		const other = seen.get(key);
		if (text && other !== undefined && other !== text) return [other, text];
		seen.set(key, text);
	}
	return undefined;
}
