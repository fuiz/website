import { describe, expect, it } from 'bun:test';
import { streakRun } from '../src/lib/feedback/celebration';
import type { RecapEntry, RecapVerdict } from '../src/lib/feedback/recap/context';

function entries(...slides: (RecapVerdict | 'poll')[]): RecapEntry[] {
	return slides.map((slide, index) => ({
		index,
		number: index + 1,
		question: '',
		graded: slide !== 'poll',
		verdict: slide === 'poll' ? 'Recorded' : slide,
		answer: null,
		correct_answer: null,
		choices: null,
		symbols: null,
		points: null
	}));
}

describe('streakRun', () => {
	it('counts the slide being shown on its own', () => {
		expect(streakRun([])).toEqual({ start: 0, count: 1 });
	});

	it('runs back through the right answers before it', () => {
		expect(streakRun(entries('Incorrect', 'Correct', 'Correct'))).toEqual({ start: 1, count: 3 });
	});

	it('stops at anything short of right', () => {
		expect(streakRun(entries('Correct', 'Partial'))).toEqual({ start: 2, count: 1 });
		expect(streakRun(entries('Correct', 'Unanswered'))).toEqual({ start: 2, count: 1 });
	});

	it('neither breaks nor counts slides without a right answer', () => {
		expect(streakRun(entries('Correct', 'poll', 'Correct'))).toEqual({ start: 0, count: 3 });
	});

	it('starts the run at its first right answer, not a poll before it', () => {
		expect(streakRun(entries('Incorrect', 'poll', 'Correct'))).toEqual({ start: 2, count: 2 });
	});
});
