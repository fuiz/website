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

/** An item of an order in its right place, and the place the player gave it. */
export type PlacedItem = { text: string; given: number };

/** The items of an order as they should be. `undefined` unless both have the same ones. */
export function placed(given: string[], right: string[]): PlacedItem[] | undefined {
	if (given.length < 2 || sorted(given) !== sorted(right)) return undefined;
	// The same item can be there twice, and one in its place isn't given to the other.
	const free = new Set(given.keys().filter((i) => given[i] !== right[i]));
	return right.map((text, i) => {
		if (given[i] === text) return { text, given: i };
		const from = [...free].find((j) => given[j] === text) ?? i;
		free.delete(from);
		return { text, given: from };
	});
}

/** The same for an order written as one text. */
export const placedIn = (reply: string, correct: string) =>
	placed(reply.split(THEN), correct.split(THEN));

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
	choices: Choice[] | null | undefined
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
	const named = correct?.split(AND) ?? [];
	const parts = reply.split(AND);
	const isPartlyRight = parts.length > 1 && parts.some((part) => named.includes(part));
	return isPartlyRight ? [{ text: reply, wrong: false }] : undefined;
}

/**
 * The fewest items that have to move for a wrong order to become the right one, as their right
 * places. The rest already follow each other correctly, even where others push them out of place.
 */
export function toMove(items: PlacedItem[]): Set<number> {
	// The longest run that is in order; of equally long ones, the one with the most items that are
	// exactly where they belong.
	const runs: { places: number[]; exact: number }[] = [];
	const better = (a: (typeof runs)[number], b: (typeof runs)[number]) =>
		a.places.length - b.places.length || a.exact - b.exact;
	for (const [index, { given }] of items.entries()) {
		const before = runs
			.filter((_, other) => (items[other]?.given ?? 0) < given)
			.reduce((best, run) => (better(run, best) > 0 ? run : best), { places: [], exact: 0 });
		runs.push({
			places: [...before.places, index],
			exact: before.exact + (given === index ? 1 : 0)
		});
	}
	const kept = runs.reduce((best, run) => (better(run, best) > 0 ? run : best), {
		places: [],
		exact: 0
	});
	return new Set(items.keys().filter((index) => !kept.places.includes(index)));
}
