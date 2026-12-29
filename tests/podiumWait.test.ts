import { describe, expect, test } from 'bun:test';
import type { State } from '../src/routes/[[locale]]/play';
import { endsOnPodium } from '../src/routes/[[locale]]/play/podiumWait';

const on = (Slide: object, index = 0) => ({ index, count: 3, score: 0, Slide }) as State;
const summary = (score: object | undefined, points_awarded = 1000) =>
	({
		Game: {
			Summary: {
				score,
				points: [0],
				config: { title: '', slides: [{ Poll: { title: '', answers: [], points_awarded } }] }
			}
		}
	}) as unknown as State;

const second = summary({ points: 400, position: 1 });

describe('the summary waits for the podium on the big screen', () => {
	test('when the quiz is ended on a question, or on the scores before the last', () => {
		expect(endsOnPodium(on({ Poll: 'AnswersResults' }), second)).toBe(true);
		expect(endsOnPodium(on({ Score: {} }, 1), second)).toBe(true);
	});

	test('but not after the last scores, which were the podium', () => {
		expect(endsOnPodium(on({ Score: {} }, 2), second)).toBe(false);
	});

	test('nor where there is none', () => {
		const slide = on({ Poll: 'AnswersResults' });
		expect(endsOnPodium(slide, summary(undefined))).toBe(false);
		expect(endsOnPodium(slide, summary({ points: 0, position: 0 }))).toBe(false);
		expect(endsOnPodium(slide, summary({ points: 0, position: 1 }, 0))).toBe(false);
		expect(endsOnPodium(undefined, second)).toBe(false);
	});
});
