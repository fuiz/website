/**
 * What a typed answer is compared by, the same way the server does it: phones type the curly
 * apostrophe and most keyboards the straight one, so they count as the same.
 */
export function answerKey(text: string, caseSensitive: boolean): string {
	const plain = text.trim().replace(/[\u2018\u2019\u02BC]/g, "'");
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
