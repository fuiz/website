import { describe, expect, it } from 'bun:test';
import type { IdlessFuizConfig } from '../src/lib/types';
import {
	answeredWith,
	asked,
	canPractice,
	mixedUp,
	type PracticeAnswer,
	practiceEntry,
	practiceRun
} from '../src/routes/[[locale]]/play/practice';

const ask = { introduce_question: null, time_limit: null, points_awarded: 1000 };
const picture = { Image: { HashReference: { hash: 'a', alt: 'A map' } } };
const answers = [
	{ content: { Text: 'Two' }, correct: true },
	{ content: { Text: 'Three' }, correct: true },
	{ content: { Text: 'Four' }, correct: false }
];

const slides = [
	{ InfoSlide: { title: 'Read this', body: 'First', duration: null } },
	{ MultipleChoice: { title: 'Prime?', ...ask, answers } },
	{ MultipleChoice: { title: 'Primes?', ...ask, answers, answer_mode: 'MultipleAnswers' } },
	{
		TypeAnswer: { title: 'Capital?', ...ask, case_sensitive: false, answers: ['Paris', 'Lutetia'] }
	},
	{ Poll: { title: 'Best?', ...ask, answers: [{ Text: 'A' }, { Text: 'B' }] } },
	{
		Order: { title: 'Order', ...ask, axis_labels: {}, answers: ['a', 'b', 'c'], explanation: 'Abc' }
	},
	{
		Slider: {
			title: 'Boils?',
			...ask,
			range: { min: 0, max: 200, step: 0.1 },
			correct: 100,
			tolerance: 5,
			unit: '%'
		}
	},
	{
		Pin: {
			title: 'Where?',
			media: picture,
			...ask,
			correct_area: { Rectangle: { x: 0, y: 0, width: 0.5, height: 0.5 } }
		}
	},
	{ Pin: { title: 'Anywhere', media: picture, ...ask, correct_area: null } },
	{ Scale: { title: 'Fun?', ...ask, min: 1, max: 5, style: 'Agreement', labels: {} } },
	{ FreeText: { title: 'Say', ...ask, mode: 'WordCloud', max_entries: 2, max_entry_length: 20 } },
	{
		Brainstorm: {
			title: 'Ideas?',
			points_awarded: 0,
			max_ideas_per_player: 3,
			max_votes_per_player: 2,
			max_idea_length: 90
		}
	}
] as unknown as IdlessFuizConfig['slides'];
const quiz = { title: 'Mixed', slides } as IdlessFuizConfig;

const verdict = (index: number, answer: PracticeAnswer) =>
	practiceEntry(quiz, index, answer).verdict;

describe('which slides are practiced', () => {
	it('has every kind of slide', () => {
		expect(practiceRun(quiz)).toEqual(slides.map((_, index) => index));
	});

	it('needs a finished question', () => {
		expect(canPractice(quiz)).toBe(true);
		expect(canPractice({ ...quiz, slides: [slides[4]] })).toBe(true);
		expect(canPractice({ ...quiz, slides: [slides[0]] })).toBe(false);
		const none = { MultipleChoice: { title: '', ...ask, answers: [] } };
		expect(canPractice({ ...quiz, slides: [none] })).toBe(false);
	});
});

describe('how an answer does', () => {
	it.each([
		[1, 0, 'Correct'],
		[1, 2, 'Incorrect'],
		[2, [1, 0], 'Correct'],
		[2, [0], 'Partial'],
		[2, [0, 2], 'Incorrect'],
		[3, ' paris ', 'Correct'],
		[3, 'Rome', 'Incorrect'],
		[5, ['a', 'b', 'c'], 'Correct'],
		[5, ['b', 'a', 'c'], 'Incorrect'],
		[6, 105, 'Correct'],
		[6, 105.1, 'Incorrect'],
		[7, { x: 0.2, y: 0.2 }, 'Correct'],
		[7, { x: 0.7, y: 0.2 }, 'Incorrect']
	] as [number, PracticeAnswer, string][])('slide %p with %p is %p', (index, answer, expected) => {
		expect(verdict(index, answer) as string).toBe(expected);
	});

	it('counts questions as a game does, past the opinions but not the info slides', () => {
		expect(practiceEntry(quiz, 5, ['a', 'b', 'c']).number).toBe(5);
	});

	it.each([
		[4, 1, 'B'],
		[8, { x: 0.5, y: 0.5 }, undefined],
		[9, 4, '4'],
		[10, ['fun', 'quick'], 'fun, quick'],
		[11, ['a park'], 'a park']
	] as [
		number,
		PracticeAnswer,
		string | undefined
	][])('only keeps an opinion, as on slide %p', (index, answer, words) => {
		const entry = practiceEntry(quiz, index, answer);
		expect(entry).toMatchObject({ graded: false, verdict: 'Recorded' });
		expect(entry.answer ?? undefined).toBe(words);
		expect(entry.correct_answer).toBeUndefined();
	});

	it('says both answers in words', () => {
		expect(practiceEntry(quiz, 2, [2, 0])).toMatchObject({
			answer: 'Two, Four',
			correct_answer: 'Two, Three'
		});
		expect(practiceEntry(quiz, 5, ['b', 'a', 'c'])).toMatchObject({
			answer: 'b → a → c',
			correct_answer: 'a → b → c',
			explanation: 'Abc'
		});
	});
});

describe('the screens', () => {
	it('gives nothing away before the answer', () => {
		const known = ['correct', 'results', 'tolerance', 'correct_area', 'explanation'];
		for (const index of practiceRun(quiz)) {
			const shown = asked(slides[index]) ?? {};
			expect(known.filter((key) => key in shown)).toEqual([]);
		}
		expect(asked(slides[3])).not.toHaveProperty('answers');
	});

	it('has every point of a scale', () => {
		expect(asked(slides[9])).toMatchObject({ points: [1, 2, 3, 4, 5] });
	});

	it('shows the right answer with the one that was given', () => {
		const order = slides[5];
		const before = asked(order);
		if (!before) throw new Error('nothing was asked');
		expect(answeredWith(order, before, ['b', 'a', 'c'])).toMatchObject({
			Order: 'AnswersResults',
			answered: ['b', 'a', 'c'],
			answers: ['a', 'b', 'c']
		});
	});
});

describe('mixing up an order', () => {
	it('never comes out right already', () => {
		// Leaves every item where it is
		expect(mixedUp(['a', 'b', 'c'], () => 0.999)).not.toEqual(['a', 'b', 'c']);
		expect(mixedUp(['a', 'b', 'c'], () => 0).toSorted()).toEqual(['a', 'b', 'c']);
	});
});
