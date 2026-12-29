/**
 * What a typed answer is compared by, the same way the server does it: phones type the curly
 * apostrophe and most keyboards the straight one, so they count as the same. So does an accent
 * typed after its letter.
 */
export function answerKey(text: string, caseSensitive: boolean): string {
	const plain = text
		.trim()
		.normalize('NFC')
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
