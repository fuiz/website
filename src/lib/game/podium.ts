/** Everyone who played and their points, best first. */
export type Standings = [name: string, score: number][];

/** How many places stand on a block. */
const BLOCKS = 3;

/** The reveal's beats, in milliseconds. It ends inside the five seconds that
 *  auto-advance leaves the scores up for. */
const FIRST_BEAT = 300;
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
 * When each block starts to rise, by place from the winner down, and when the
 * places below them appear. The reveal runs from the lowest block up to the
 * winner and has a beat only for a place somebody took: with two players it
 * opens on second place, and with one on the winner.
 */
export function podiumReveal(entrants: number): { blocks: number[]; rest: number } {
	const count = Math.min(BLOCKS, entrants);
	return {
		blocks: Array.from({ length: count }, (_, place) => FIRST_BEAT + (count - 1 - place) * BEAT),
		rest: FIRST_BEAT + count * BEAT
	};
}

/**
 * When the podium gives away who took `place`, counted from 0. Players' phones
 * are not told how many people played, so this assumes a full podium: in a
 * smaller game they run a beat or two late, never early.
 */
export function placeShownAt(place: number): number {
	const { blocks, rest } = podiumReveal(BLOCKS);
	return (place < BLOCKS ? blocks[place] + NAME_DELAY : rest) + PHONE_MARGIN;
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
