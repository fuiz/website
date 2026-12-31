/** Everyone who played and their points, best first. */
export type Standings = [name: string, score: number][];

/** How many places stand on a block. */
const BLOCKS = 3;

/** How many blocks fit side by side, when a tie needs more than one a place. */
const MOST_BLOCKS = 5;

/** The reveal's beats, in milliseconds. It ends inside the five seconds that
 *  auto-advance leaves the scores up for. */
const FIRST_BEAT = 120;
const BEAT = 1000;

/** From a block starting to rise to the name appearing on it. */
export const NAME_DELAY = 550;

/** Keeps a phone from getting ahead of a host's screen that is slower to start. */
const PHONE_MARGIN = 350;

/** A podium needs someone to have earned a place on it. */
export function hasWinner(standings: Standings): boolean {
	return standings.length > 0 && standings[0][1] > 0;
}

/**
 * The place each score takes, counted from 0, for scores sorted best first.
 * Equal scores share a place and the ones they take up are skipped, so two
 * winners are followed by third place.
 */
export function sharedPlaces(scores: number[]): number[] {
	return scores.map((score) => scores.indexOf(score));
}

export type Placed = { name: string; score: number; place: number };

/**
 * Who stands on a block, who is listed below, and when each appears. The reveal
 * runs from the lowest block up to the winner and has a beat only for a place
 * somebody took: with two players it opens on second place, and with one on the
 * winner. Players who tied stand on blocks of the same height that rise
 * together. Nobody stands on one without a point to their name.
 */
export function podiumReveal(standings: Standings): {
	blocks: (Placed & { at: number })[];
	below: Placed[];
	rest: number;
} {
	const places = sharedPlaces(standings.map(([, score]) => score));
	const placed = standings.map(([name, score], index) => ({ name, score, place: places[index] }));
	const winners = placed.filter(({ place, score }) => place < BLOCKS && score > 0).length;
	const count = winners <= MOST_BLOCKS ? winners : BLOCKS;
	const taken = [...new Set(places.slice(0, count))];
	return {
		blocks: placed.slice(0, count).map((entry) => ({
			...entry,
			at: FIRST_BEAT + (taken.length - 1 - taken.indexOf(entry.place)) * BEAT
		})),
		below: placed.slice(count),
		rest: FIRST_BEAT + taken.length * BEAT
	};
}

/**
 * When the podium gives away who took `place`, counted from 0. Players' phones
 * are not told how many people played, so this assumes a full podium: in a
 * smaller game they run a beat or two late, never early.
 */
export function placeShownAt(place: number, score: number): number {
	const beats = Math.max(0, BLOCKS - 1 - place);
	return (
		(place < BLOCKS && score > 0
			? FIRST_BEAT + beats * BEAT + NAME_DELAY
			: FIRST_BEAT + BLOCKS * BEAT) + PHONE_MARGIN
	);
}

/**
 * The final standings, from each entrant's points on every slide. Those points
 * arrive in no particular order, so ties keep the order of the last scores
 * shown, which is also the order on the players' phones.
 */
export function finalStandings(
	results: Record<string, number[]>,
	lastShown: Standings = []
): Standings {
	const shownAt = new Map(lastShown.map(([name], index) => [name, index]));
	const at = (name: string) => shownAt.get(name) ?? lastShown.length;
	return Object.entries(results)
		.map(([name, points]): [string, number] => [name, points.reduce((a, b) => a + b, 0)])
		.sort((a, b) => b[1] - a[1] || at(a[0]) - at(b[0]) || a[0].localeCompare(b[0]));
}
