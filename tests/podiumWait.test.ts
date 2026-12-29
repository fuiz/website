import { describe, expect, test } from 'bun:test';
import type { State } from '../src/routes/[[locale]]/play';
import { endsOnPodium, podiumWait, podiumWaits } from '../src/routes/[[locale]]/play/podiumWait';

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

describe('podiumWait', () => {
	const stored = new Map<string, string>();
	const storage = {
		getItem: (key: string) => stored.get(key) ?? null,
		setItem: (key: string, value: string) => void stored.set(key, value)
	};

	test('carries on after a refresh, and starts over for another player id', () => {
		const { localStorage, sessionStorage } = globalThis;
		Object.assign(globalThis, { localStorage: storage, sessionStorage: storage });
		try {
			stored.set('12_play', 'one');
			expect(podiumWaits('12', 1000)).toBe(false);
			const whole = podiumWait('12', 0, 900, 1000);
			expect(whole).toBeGreaterThan(1000);
			expect(podiumWaits('12', 1500)).toBe(true);
			expect(podiumWait('12', 0, 900, 1500)).toBe(whole - 500);
			expect(podiumWait('12', 0, 900, 90_000)).toBe(0);
			expect(podiumWaits('12', 90_000)).toBe(false);
			stored.set('12_play', 'two');
			expect(podiumWait('12', 0, 900, 90_000)).toBe(whole);
		} finally {
			Object.assign(globalThis, { localStorage, sessionStorage });
		}
	});
});
