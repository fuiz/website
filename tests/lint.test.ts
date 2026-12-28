import { describe, expect, it } from 'bun:test';
import { lintProblems } from '../src/lib/question-types/lint';
import { lintProblemMessages } from '../src/lib/question-types/lintMessages';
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
		expect(lines).toEqual(['Slide 2 (Multiple Choice): Missing a correct answer']);
		expect(lintProblemMessages(config([mcq([{ text: 'A', correct: true }])]))).toBeUndefined();
		expect(lintProblemMessages(config([]))).toHaveLength(1);
	});
});
