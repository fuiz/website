import { describe, expect, it } from 'bun:test';
import { lintProblemMessages } from '../src/lib/question-types/common/lintMessages';
import { acceptedStops } from '../src/lib/question-types/slider/slide';
import { lintProblems } from '../src/lib/question-types/slides';
import type { GenericFuizConfig } from '../src/lib/types';

const mcq = (answers: { text: string; correct: boolean }[]) => ({
	MultipleChoice: {
		title: 'Question',
		media: undefined,
		introduce_question: 0,
		time_limit: 30000,
		points_awarded: 1000,
		answers: answers.map((a) => ({ correct: a.correct, content: { Text: a.text } }))
	}
});

const config = (slides: unknown[]) => ({ title: 'Quiz', slides }) as GenericFuizConfig<unknown>;

describe('lintProblems', () => {
	it('finds no problem in a sound fuiz', () => {
		expect(lintProblems(config([mcq([{ text: 'A', correct: true }])]))).toEqual([]);
	});

	it('reports the problem on every slide that has one, in slide order', () => {
		const problems = lintProblems(
			config([
				mcq([{ text: 'A', correct: true }]),
				mcq([{ text: 'A', correct: false }]),
				mcq([]),
				mcq([{ text: '', correct: true }])
			])
		);
		expect(problems).toEqual([
			{ issue: 'no_correct', slide: 1 },
			{ issue: 'no_answers', slide: 2 },
			{ issue: 'empty_answer', slide: 3 }
		]);
	});

	it('names the slide, its type and what is missing', () => {
		const lines = lintProblemMessages(
			config([mcq([{ text: 'A', correct: true }]), mcq([{ text: 'A', correct: false }])])
		);
		expect(lines).toEqual(['Question 2 (Multiple Choice): Missing a correct answer']);
		expect(lintProblemMessages(config([mcq([{ text: 'A', correct: true }])]))).toBeUndefined();
		expect(lintProblemMessages(config([]))).toHaveLength(1);
	});
});

describe('slider', () => {
	const slider = (range: object, correct: number, tolerance?: number) =>
		lintProblems(config([{ Slider: { title: '', range, correct, tolerance } }])).map(
			({ issue }) => issue
		);

	it('asks for a right answer the slider can stop on', () => {
		expect(slider({ min: 0, max: 100, step: 5 }, 7, 0)).toEqual(['correct_between_stops']);
		expect(slider({ min: 0, max: 100, step: 5 }, 7, 2)).toEqual([]);
		// 0, 3, … 99 never gets to 100
		expect(slider({ min: 0, max: 100, step: 3 }, 100)).toEqual(['correct_between_stops']);
		expect(slider({ min: 0, max: 5, step: 0.1 }, 2.3)).toEqual([]);
	});

	it('asks for a step that fits in the range', () => {
		expect(slider({ min: 0, max: 0.5, step: 1 }, 0, 5)).toEqual(['correct_between_stops']);
		expect(slider({ min: -1, max: 1, step: 0.01 }, 0.3, 0)).toEqual([]);
	});

	it('refuses more stops than the game takes', () => {
		expect(slider({ min: 0, max: 100000, step: 1 }, 5, 0)).toEqual(['too_many_stops']);
	});

	it('knows which stops count', () => {
		const slide = {
			title: '',
			points_awarded: 1000,
			range: { min: 0, max: 100, step: 10 },
			correct: 95,
			tolerance: 15
		};
		expect(acceptedStops(slide)).toEqual([80, 100]);
	});
});
