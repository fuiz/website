import { describe, expect, it } from 'bun:test';
import type { Answer } from '../src/lib/client';
import type { IdlessFuizConfig } from '../src/lib/types';
import {
	answeredWith,
	asked,
	canPractice,
	mixedUp,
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

const entryOf = (index: number, answer: Answer) =>
	practiceEntry(quiz, index, asked(slides[index]), answer);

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
		[1, { Pick: 0 }, 'Correct'],
		[1, { Pick: 2 }, 'Incorrect'],
		[2, { Picks: [1, 0] }, 'Correct'],
		[2, { Picks: [0] }, 'Partial'],
		[2, { Picks: [0, 2] }, 'Incorrect'],
		[3, { Text: ' paris ' }, 'Correct'],
		[3, { Text: 'Rome' }, 'Incorrect'],
		[5, { Texts: ['a', 'b', 'c'] }, 'Correct'],
		[5, { Texts: ['b', 'a', 'c'] }, 'Incorrect'],
		[6, { Number: 105 }, 'Correct'],
		[6, { Number: 105.1 }, 'Incorrect'],
		[7, { Point: { x: 0.2, y: 0.2 } }, 'Correct'],
		[7, { Point: { x: 0.7, y: 0.2 } }, 'Incorrect']
	] as [number, Answer, string][])('slide %p with %p is %p', (index, answer, expected) => {
		expect(entryOf(index, answer).verdict as string).toBe(expected);
	});

	it('counts questions as a game does, past the opinions but not the info slides', () => {
		expect(entryOf(5, { Texts: ['a', 'b', 'c'] }).number).toBe(5);
	});

	it.each([
		[4, { Pick: 1 }, 'B'],
		[8, { Point: { x: 0.5, y: 0.5 } }, null],
		[9, { Number: 4 }, '4'],
		[10, { Texts: ['fun', 'quick'] }, 'fun, quick'],
		[11, { Texts: ['a park'] }, 'a park']
	] as [
		number,
		Answer,
		string | null
	][])('only keeps an opinion, as on slide %p', (index, answer, words) => {
		const entry = entryOf(index, answer);
		expect(entry).toMatchObject({ graded: false, verdict: 'Recorded' });
		expect(entry.answer).toBe(words);
		expect(entry.correct_answer).toBeNull();
	});

	it('says both answers in words', () => {
		expect(entryOf(2, { Picks: [2, 0] })).toMatchObject({
			answer: 'Two, Four',
			correct_answer: 'Two, Three'
		});
		expect(entryOf(5, { Texts: ['b', 'a', 'c'] })).toMatchObject({
			answer: 'b → a → c',
			correct_answer: 'a → b → c',
			explanation: 'Abc'
		});
	});
});

describe('the screens', () => {
	it('gives nothing away before the answer', () => {
		for (const index of practiceRun(quiz).slice(1)) {
			expect(asked(slides[index])).toMatchObject({ phase: 'Open', task: { given: null } });
		}
		expect(asked(slides[3])).toMatchObject({ task: { kind: 'TypeAnswer', given: null } });
	});

	it('has every point of a scale', () => {
		expect(asked(slides[9])).toMatchObject({ task: { points: [1, 2, 3, 4, 5] } });
	});

	it('shows the right answer with the one that was given', () => {
		const order = slides[5];
		const given = ['b', 'a', 'c'];
		expect(answeredWith(order, asked(order), { Texts: given })).toMatchObject({
			phase: 'Results',
			outcome: { kind: 'Order', given, items: ['a', 'b', 'c'] },
			explanation: 'Abc'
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
