import { describe, expect, test } from 'bun:test';
import type { State } from '../src/routes/[[locale]]/play';
import { withoutLateAnswer } from '../src/routes/[[locale]]/play/lateAnswer';

const slide = (Slide: object) => ({ index: 2, count: 5, score: 0, Slide }) as State;

const answerOn = (Slide: object) => {
	const state = withoutLateAnswer(slide(Slide));
	return 'Slide' in state ? (state.Slide as Record<string, unknown>).answered : undefined;
};

const counted = (...counts: number[]) =>
	counts.map((count, index) => ({ count, correct: index === 0 }));
const range = { min: 0, max: 1, step: 0.1 };
const landed = (...values: number[]) => ({
	distribution: values.map((value) => ({ value, count: 1 })),
	average: 0,
	correct_count: 0,
	total_count: values.length
});

describe('an answer the results leave out came too late', () => {
	test('on a choice nobody is counted for', () => {
		const choice = { MultipleChoice: 'AnswersResults', answered: 0 };
		expect(answerOn({ ...choice, results: counted(0, 4) })).toBeUndefined();
		expect(answerOn({ ...choice, results: counted(1, 4) })).toBe(0);
		expect(answerOn({ ...choice, answered: [0, 1], results: counted(3, 0) })).toBeUndefined();
	});

	test('on polls and scales', () => {
		const poll = { Poll: 'AnswersResults', answered: 1 };
		expect(answerOn({ ...poll, results: { counts: [2, 0], total_count: 2 } })).toBeUndefined();
		expect(answerOn({ ...poll, results: { counts: [0, 1], total_count: 1 } })).toBe(1);
		const scale = { Scale: 'AnswersResults', points: [1, 2, 3], answered: 3 };
		expect(answerOn({ ...scale, results: { counts: [5, 0, 0] } })).toBeUndefined();
		expect(answerOn({ ...scale, results: { counts: [0, 0, 1] } })).toBe(3);
	});

	test('on a slider, give or take rounding', () => {
		const slider = { Slider: 'AnswersResults', range, answered: 0.1 + 0.2 };
		expect(answerOn({ ...slider, results: landed(0.2, 0.4) })).toBeUndefined();
		expect(answerOn({ ...slider, results: landed(0.3) })).toBe(0.1 + 0.2);
	});

	test('on an order nobody is counted as having right, or wrong', () => {
		const order = { Order: 'AnswersResults', answers: ['a', 'b'] };
		expect(answerOn({ ...order, answered: ['a', 'b'], results: [0, 3] })).toBeUndefined();
		expect(answerOn({ ...order, answered: ['b', 'a'], results: [3, 0] })).toBeUndefined();
		expect(answerOn({ ...order, answered: ['b', 'a'], results: [0, 1] })).toEqual(['b', 'a']);
	});

	test('on votes for an idea without any', () => {
		const votes = { Brainstorm: 'AnswersResults', ideas: ['Zoo', 'Sea', 'Zoo'], answered: [0] };
		const result = (zoo: number) => ({
			ideas: [
				{ text: 'Sea', votes: 2 },
				{ text: 'Zoo', votes: zoo },
				{ text: 'Zoo', votes: 0 }
			]
		});
		expect(answerOn({ ...votes, results: result(0) })).toBeUndefined();
		expect(answerOn({ ...votes, results: result(1) })).toEqual([0]);
		// Back after a refresh, the board they voted on is not known.
		expect(answerOn({ ...votes, ideas: undefined, results: result(0) })).toEqual([0]);
	});

	test('stays where the results say nothing, or are not in yet', () => {
		expect(answerOn({ TypeAnswer: 'AnswersResults', answered: 'x', results: [] })).toBe('x');
		expect(answerOn({ Pin: 'AnswersResults', answered: { x: 0, y: 0 } })).toEqual({ x: 0, y: 0 });
		expect(answerOn({ MultipleChoice: 'AnswersAnnouncement', answered: 1 })).toBe(1);
	});
});
