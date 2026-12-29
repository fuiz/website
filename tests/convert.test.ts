import { describe, expect, it } from 'bun:test';
import type { Slide } from '../src/lib/types';
import {
	applyToAll,
	convertSlide,
	followsAll,
	slideKind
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
const tf = ['True', 'False'] as const;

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
