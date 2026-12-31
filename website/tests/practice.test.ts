import { beforeAll, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { type Answer, PracticeSession } from '../src/lib/client';
import { initSync } from '../src/lib/client/generated/client';
import { isWithinTolerance } from '../src/lib/game/sliderFormat';
import { isPinOnTarget } from '../src/lib/question-types/pin/shared/correctness';
import { isTypedAnswerCorrect } from '../src/lib/question-types/type-answer/shared';
import type { IdlessFuizConfig, PinShape } from '../src/lib/types';
import { canPractice } from '../src/routes/[[locale]]/play/practice';

/**
 * How practice goes is tested where it is written, in client/tests. A few things are known here
 * too, for pages that don't load the client. This is about both saying the same.
 */
beforeAll(() => {
	initSync({
		module: readFileSync(new URL('../src/lib/client/generated/client_bg.wasm', import.meta.url))
	});
});

const ask = { introduce_question: null, time_limit: null, points_awarded: 1000 };
const media = { Image: { Url: { url: 'https://example.com/map.png', alt: 'A map' } } };
const quizOf = (...slides: unknown[]) => ({ title: '', slides }) as unknown as IdlessFuizConfig;

/** Whether the client takes an answer as right */
function isRight(slide: unknown, answer: Answer): boolean {
	const practice = new PracticeSession(quizOf(slide));
	practice.answer(answer);
	const shown = practice.view().slide;
	if (shown?.phase !== 'Results') throw new Error('it has no results');
	return shown.verdict === 'Correct';
}

it('takes a question to practice, not only something to read', () => {
	expect(canPractice(quizOf({ InfoSlide: { title: 'Read this', duration: null } }))).toBe(false);
});

describe('both sides agree on', () => {
	const choice = (correct: boolean) => ({ content: { Text: 'a' }, correct });
	const pin = (correct_area: PinShape | null, picture: unknown = media) => ({
		Pin: { title: '', ...ask, media: picture, correct_area }
	});
	const line = { Rectangle: { x: 0.5, y: 0.5, width: 0, height: 0.2 } };

	it.each([
		['a question', true, { MultipleChoice: { title: '', ...ask, answers: [choice(true)] } }],
		['nothing right', false, { MultipleChoice: { title: '', ...ask, answers: [choice(false)] } }],
		[
			'no answers',
			false,
			{ TypeAnswer: { title: '', ...ask, case_sensitive: false, answers: [' '] } }
		],
		[
			'one thing to order',
			false,
			{ Order: { title: '', ...ask, axis_labels: {}, answers: ['a'] } }
		],
		['a poll', true, { Poll: { title: '', ...ask, answers: [{ Text: 'a' }] } }],
		['an empty poll', false, { Poll: { title: '', ...ask, answers: [] } }],
		['a pin anywhere', true, pin(null)],
		['no picture', false, pin(null, null)],
		['a target that is a line', false, pin(line)]
	] as [string, boolean, unknown][])('what can be practiced: %s', (_, possible, slide) => {
		expect(canPractice(quizOf(slide))).toBe(possible);
		expect(new PracticeSession(quizOf(slide)).view().of).toBe(possible ? 1 : 0);
	});

	it('what was typed', () => {
		const accepted = ["Don't", 'New York', '-5', 'Café', '\u0645\u06cc\u200c\u062e'];
		const typed = [
			...accepted,
			'Don\u2019t',
			'dont',
			' new\u00a0 york ',
			'\u22125',
			'5',
			'Cafe\u0301',
			'cafe',
			'New\u200b York',
			'\u0645\u06cc\u062e',
			'',
			' '
		];
		for (const case_sensitive of [true, false]) {
			for (const answer of accepted) {
				const slide = { TypeAnswer: { title: '', ...ask, case_sensitive, answers: [answer] } };
				for (const text of typed) {
					const here = isTypedAnswerCorrect(text, [answer], case_sensitive);
					expect([text, answer, isRight(slide, { Text: text })]).toEqual([text, answer, here]);
				}
			}
		}
	});

	it('a number', () => {
		const range = { min: 0, max: 3, step: 0.1 };
		const slide = { Slider: { title: '', ...ask, range, correct: 2.3, tolerance: 0.2 } };
		for (let stop = 0; stop <= 30; stop++) {
			const value = range.min + stop * range.step;
			expect([value, isRight(slide, { Number: value })]).toEqual([
				value,
				isWithinTolerance(value, 2.3, 0.2, range)
			]);
		}
	});

	it('a spot on a picture', () => {
		const shapes: PinShape[] = [
			{ Rectangle: { x: 0.3, y: 0, width: -0.1, height: 0.3 } },
			{ Ellipse: { center: { x: 0.5, y: 0.5 }, radius_x: 0.3, radius_y: 0.1 } },
			{
				Polygon: {
					points: [
						{ x: 0.5, y: 0 },
						{ x: 1, y: 1 },
						{ x: 0.5, y: 0.7 },
						{ x: 0, y: 1 }
					]
				}
			}
		];
		for (const shape of shapes) {
			for (let i = 0; i <= 100; i++) {
				const Point = { x: (i % 11) * 0.1, y: Math.floor(i / 11) * 0.1 };
				expect([Point, isRight(pin(shape), { Point })]).toEqual([
					Point,
					isPinOnTarget(Point, shape)
				]);
			}
		}
	});
});
