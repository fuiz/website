import { describe, expect, it } from 'bun:test';
import type { Slide } from '../src/lib/types';
import {
	applyToAll,
	changeSlide,
	convertSlide,
	type Forms,
	followsAll,
	isDragged,
	slideKind,
	slideVariant
} from '../src/routes/[[locale]]/create/convert';

const base = { title: 'Q', introduce_question: 3000, time_limit: 20000, points_awarded: 500 };
const text = (Text: string, correct: boolean, id: number) => ({ content: { Text }, correct, id });
const quiz = (): Slide => ({
	MultipleChoice: {
		...base,
		answers: [text('a', false, 0), text('b', true, 1), text(' ', false, 2)]
	},
	id: 1
});
const fresh = { title: '', introduce_question: 5000, time_limit: 60000, points_awarded: 1000 };
const typed = (): Slide => ({
	TypeAnswer: { ...fresh, case_sensitive: false, answers: [{ text: '', id: 0 }] },
	id: 1
});
const poll = (): Slide => ({
	Poll: { ...fresh, points_awarded: 0, answers: [{ content: { Text: '' }, id: 0 }] },
	id: 1
});
const emptyQuiz = (): Slide => ({
	MultipleChoice: { ...fresh, answers: [text('', false, 0), text('', false, 1)] },
	id: 1
});
const info = (): Slide => ({ InfoSlide: { title: 'I', duration: null }, id: 1 });
const tf = [
	['True', 'False'],
	['Wahr', 'Falsch']
] as const;

describe('slideVariant', () => {
	it('names the type, also of a stand-in for a dragged question', () => {
		expect(slideVariant(quiz())).toBe('MultipleChoice');
		const standIn = { ...info(), isDndShadowItem: true } as unknown as Slide;
		expect(slideVariant(standIn)).toBe('InfoSlide');
	});
	it('tells such a stand-in by its id', () => {
		expect(isDragged(quiz())).toBe(false);
		expect(isDragged({ ...quiz(), id: 'id:dnd-shadow-placeholder-0000' } as never)).toBe(true);
	});
});

describe('convertSlide', () => {
	it('keeps the question, its times and points', () => {
		const slide = convertSlide(quiz(), typed(), 16);
		expect(slide).toMatchObject({ TypeAnswer: { ...base, case_sensitive: false } });
	});
	it('accepts only the right answers when they are typed', () => {
		const slide = convertSlide(quiz(), typed(), 16);
		expect('TypeAnswer' in slide && slide.TypeAnswer.answers.map((a) => a.text)).toEqual(['b']);
	});
	it('gives a poll every written answer, and no points', () => {
		const slide = convertSlide(quiz(), poll(), 8);
		if (!('Poll' in slide)) throw new Error('not a poll');
		expect(slide.Poll.answers.map((a) => a.content.Text)).toEqual(['a', 'b']);
		expect(slide.Poll.points_awarded).toBe(0);
	});
	it('gives a question made from a poll the usual points', () => {
		const slide = convertSlide(poll(), emptyQuiz(), 8);
		expect(slide).toMatchObject({ MultipleChoice: { points_awarded: 1000 } });
		expect('MultipleChoice' in slide && slide.MultipleChoice.answers.length).toBe(2);
	});
	it('keeps no more answers than fit', () => {
		const slide = convertSlide(quiz(), poll(), 1);
		expect('Poll' in slide && slide.Poll.answers.length).toBe(1);
	});
	it('leaves true or false its own answers', () => {
		const target: Slide = {
			MultipleChoice: { ...fresh, answers: [text('True', true, 0), text('False', false, 1)] },
			id: 1
		};
		expect(slideKind(convertSlide(quiz(), target, 8), tf)).toBe('true-false');
	});
});

describe('slideKind', () => {
	it('knows true or false in another language, but not half of each', () => {
		const pair = (a: string, b: string): Slide => ({
			MultipleChoice: { ...fresh, answers: [text(a, true, 0), text(b, false, 1)] },
			id: 1
		});
		expect(slideKind(pair('Falsch', 'Wahr'), tf)).toBe('true-false');
		expect(slideKind(pair('TRUE', 'FALSE'), tf)).toBe('true-false');
		expect(slideKind(pair('True', 'Falsch'), tf)).toBe('quiz');
	});
});

describe('changeSlide', () => {
	const forms = (): Forms => ({ byKind: new Map(), given: [] });
	const texts = (slide: Slide) =>
		'MultipleChoice' in slide && slide.MultipleChoice.answers.map((a) => a.content.Text);

	it('brings back the answers of the type it had before, with the question as it is now', () => {
		const known = forms();
		const once = changeSlide(quiz(), 'quiz', 'type-answer', typed(), 16, known);
		if (!('TypeAnswer' in once)) throw new Error('not typed');
		once.TypeAnswer.title = 'New';
		const back = changeSlide(once, 'type-answer', 'quiz', emptyQuiz(), 8, known);
		expect(texts(back)).toEqual(['a', 'b', ' ']);
		expect(back).toMatchObject({ MultipleChoice: { title: 'New', time_limit: 20000 } });
	});

	it('takes the answers written in between instead', () => {
		const known = forms();
		const once = changeSlide(quiz(), 'quiz', 'type-answer', typed(), 16, known);
		if (!('TypeAnswer' in once)) throw new Error('not typed');
		once.TypeAnswer.answers[0].text = 'c';
		const back = changeSlide(once, 'type-answer', 'quiz', emptyQuiz(), 8, known);
		expect(texts(back)).toEqual(['c', '']);
	});

	it('accepts what is right now, after another answer was marked', () => {
		const known = forms();
		const once = changeSlide(quiz(), 'quiz', 'type-answer', typed(), 16, known);
		const back = changeSlide(once, 'type-answer', 'quiz', emptyQuiz(), 8, known);
		if (!('MultipleChoice' in back)) throw new Error('not a quiz');
		const { answers } = back.MultipleChoice;
		answers.forEach((answer) => {
			answer.correct = answer.content.Text === 'b';
		});
		expect(changeSlide(back, 'quiz', 'type-answer', typed(), 16, known)).toMatchObject({
			TypeAnswer: { answers: [{ text: 'b' }] }
		});
	});
});

describe('applyToAll', () => {
	it('gives times to all, and points only where there is a right answer', () => {
		const slides = [quiz(), typed(), poll(), info()];
		expect(followsAll(slides, slides[0])).toBe(false);
		applyToAll(slides, slides[0]);
		expect(followsAll(slides, slides[0])).toBe(true);
		expect(slides[1]).toMatchObject({ TypeAnswer: { time_limit: 20000, points_awarded: 500 } });
		expect(slides[2]).toMatchObject({ Poll: { introduce_question: 3000, points_awarded: 0 } });
		expect(slides[3]).toEqual(info());
	});
});
