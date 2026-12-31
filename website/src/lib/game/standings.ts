import { type Standings, sharedPlaces } from './podium';

/** How long the last order stays up to be read, and how long the names then take to move. */
export const HOLD_MS = 500;
export const MOVE_MS = 800;

type Row = {
	name: string;
	score: number;
	/** The points before, which the new ones are counted up from. */
	before: number;
	/** How many rows further down the name was; below zero, further up. */
	by: number;
};

const placeAt = (scores: number[], places: number[], index: number) =>
	// Everyone still on zero is level, so they have no place yet
	(scores[index] ?? 0) > 0 ? String(places[index] + 1) : '';

/**
 * How the rows shown get from the last standings to the new ones. Whoever wasn't among them
 * comes from just below the list, and whoever no longer is goes there, side by side in the
 * order they have there, so that no two share a row.
 */
export function standingsMoves(prior: Standings, current: Standings, rows: number) {
	const was = new Map(prior.map(([name, score], index) => [name, { score, index }]));
	const is = new Map(current.map(([name, score], index) => [name, { score, index }]));
	const shown = current.slice(0, rows);
	const wasAt = (name: string) => was.get(name)?.index ?? Infinity;
	const isAt = (name: string) => is.get(name)?.index ?? Infinity;
	const order = (a: number, b: number) => (a === b ? 0 : a - b);

	const coming = shown
		.map(([name]) => name)
		.filter((name) => wasAt(name) >= rows)
		.sort((a, b) => order(wasAt(a), wasAt(b)));
	const going = prior
		.slice(0, rows)
		.filter(([name]) => isAt(name) >= rows)
		.sort(([a], [b]) => order(isAt(a), isAt(b)));

	const next = shown.map(([name, score], index): Row => {
		const from = wasAt(name) < rows ? wasAt(name) : rows + coming.indexOf(name);
		return { name, score, before: was.get(name)?.score ?? 0, by: from - index };
	});
	const gone = going.map(
		([name, before], index): Row => ({
			name,
			score: is.get(name)?.score ?? before,
			before,
			by: wasAt(name) - (rows + index)
		})
	);

	const [oldScores, newScores] = [prior, current].map((list) => list.map(([, score]) => score));
	const [oldPlaces, newPlaces] = [oldScores, newScores].map(sharedPlaces);
	const places = shown.map((_, index) => ({
		before: placeAt(oldScores, oldPlaces, index),
		now: placeAt(newScores, newPlaces, index)
	}));

	return { next, gone, places };
}
