import type { ShownAnswer } from '$lib/answers';
import { toSorted } from '$lib/util';

/** One of the answers there were to pick from. */
export type Choice = ShownAnswer & { correct: boolean };

/** A piece of a reply as it is written, and whether it counted against the player. */
export type ReplyPart = ShownAnswer & { wrong: boolean };

/** What the server puts between the items of an order, and between several picks. */
const THEN = ' → ';
const AND = ', ';

/** Splits a reply into the choices it names, which may have commas of their own. */
export function picks(reply: string, choices: Choice[]): Choice[] | undefined {
	for (const choice of choices) {
		if (reply === choice.text) return [choice];
		if (choice.text === '' || !reply.startsWith(choice.text + AND)) continue;
		const others = choices.filter((other) => other !== choice);
		const rest = picks(reply.slice(choice.text.length + AND.length), others);
		if (rest) return [choice, ...rest];
	}
	return undefined;
}

const between = (parts: ReplyPart[], separator: string) =>
	parts.flatMap((part, i) => (i === 0 ? [part] : [{ text: separator, wrong: false }, part]));

const alphabetical = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (items: string[]) => toSorted(items, alphabetical).join(THEN);

/**
 * The parts of a reply of several, so that what was right in it isn't crossed out along with what
 * was wrong. `undefined` for a reply that is right or wrong as a whole.
 *
 * After a refresh the `choices` of a question are gone. If some of the reply looks right by its
 * words alone, none of it is called wrong.
 */
export function replyParts(
	reply: string,
	correct: string | null | undefined,
	choices: Choice[] | undefined
): ReplyPart[] | undefined {
	if (choices) {
		// Where the whole reply is one of the choices, that is what was picked.
		const picked = picks(reply, choices);
		if (!picked || picked.length < 2) return undefined;
		return between(
			picked.map(({ text, media, correct }) => ({
				text,
				...(media && { media }),
				wrong: !correct
			})),
			// Pictures stand apart without a comma
			picked.every(({ media }) => media) ? ' ' : AND
		);
	}
	const given = reply.split(THEN);
	const right = correct?.split(THEN) ?? [];
	if (given.length > 1 && sorted(given) === sorted(right)) {
		return between(
			given.map((text, i) => ({ text, wrong: text !== right[i] })),
			THEN
		);
	}
	const named = correct?.split(AND) ?? [];
	const parts = reply.split(AND);
	const isPartlyRight = parts.length > 1 && parts.some((part) => named.includes(part));
	return isPartlyRight ? [{ text: reply, wrong: false }] : undefined;
}
