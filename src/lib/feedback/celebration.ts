import type { RecapEntry } from './recap/context';

/**
 * When each beat of a right answer's celebration lands, in milliseconds from
 * the result screen appearing. The colour floods out from the sign first; the
 * points rise from behind it and fly into the score; then the recap strip
 * takes the streak.
 */
export const celebration = {
	flood: 600,
	rise: 450,
	travel: 1000,
	land: 1450,
	chip: 1550,
	join: 1650,
	joinFor: 350
} as const;

/**
 * The run of right answers ending on the slide being shown, which was answered
 * right: where it starts among the finished slides, and how many right answers
 * it holds, this one included. The finished slides come from the recap, which
 * takes this one only once its leaderboard is up. Slides without a right
 * answer, like polls, neither add to the run nor break it.
 */
export function streakRun(entries: RecapEntry[]): { start: number; count: number } {
	let start = entries.length;
	let count = 1;
	for (let i = entries.length - 1; i >= 0; i--) {
		if (!entries[i].graded) continue;
		if (entries[i].verdict !== 'Correct') break;
		start = i;
		count++;
	}
	return { start, count };
}
