import type { TypedAnswer } from '$lib/client';
import { answerKey } from '../shared';

/** One thing players could have typed, and how many did. */
export type Tally = { text: string; count: number; correct: boolean };

/**
 * Everything that was typed and every right answer, the most typed first. The server lowers
 * the case of what was typed before it compares, so a right answer is shown the way the host
 * wrote it, and once however many ways it was written.
 */
export function tally(results: TypedAnswer[], answers: string[], caseSensitive: boolean): Tally[] {
	const key = (text: string) => answerKey(text, caseSensitive);
	const rows = new Map<string, Tally>();
	for (const answer of answers) {
		if (!rows.has(key(answer))) rows.set(key(answer), { text: answer, count: 0, correct: true });
	}
	for (const { text, count } of results) {
		const row = rows.get(key(text));
		if (row) row.count += count;
		else rows.set(key(text), { text, count, correct: false });
	}
	return [...rows.values()].sort((a, b) => b.count - a.count);
}

/**
 * The first `limit` rows, with the right answers among them however few typed those. Nothing is
 * left out when that would save a single row, as saying so takes as much room.
 */
export function shortlist(rows: Tally[], limit: number): Tally[] {
	if (rows.length <= limit + 1) return rows;
	const right = rows.filter(({ correct }) => correct).slice(0, limit);
	const wrong = rows.filter(({ correct }) => !correct).slice(0, limit - right.length);
	const kept = new Set([...right, ...wrong]);
	return rows.filter((row) => kept.has(row));
}
