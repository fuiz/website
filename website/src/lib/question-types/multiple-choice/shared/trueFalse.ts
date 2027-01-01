import * as m from '$lib/paraglide/messages.js';
import { locales } from '$lib/paraglide/runtime';

/** "True" and "False" in every language, as a quiz may be written in another one than the page. */
const pairs = (): [string, string][] =>
	locales.map((locale) => [m.answer_true({}, { locale }), m.answer_false({}, { locale })]);

/** Whether these answers are those of a true or false question */
export function isTrueFalse(answers: string[]): boolean {
	const texts = answers.map((text) => text.trim().toLowerCase());
	return (
		texts.length === 2 &&
		pairs().some((pair) => pair.every((text) => texts.includes(text.toLowerCase())))
	);
}
