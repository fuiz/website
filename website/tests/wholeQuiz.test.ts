import { afterEach, describe, expect, it } from 'bun:test';
import { wholeQuiz } from '../src/lib/quiz/wholeQuiz';

const quiz = {
	title: 'Space',
	slides: [{ InfoSlide: { title: 'One' } }, { InfoSlide: { title: 'Two' } }]
} as unknown as Parameters<typeof wholeQuiz.keep>[1];

afterEach(() => {
	Reflect.deleteProperty(globalThis, 'sessionStorage');
	Reflect.deleteProperty(globalThis, 'localStorage');
});

function store(name = 'sessionStorage') {
	const kept = new Map<string, string>();
	Object.defineProperty(globalThis, name, {
		configurable: true,
		value: {
			getItem: (key: string) => kept.get(key) ?? null,
			setItem: (key: string, value: string) => void kept.set(key, value)
		}
	});
}

describe('playing again after ending early', () => {
	it('brings back the questions that were not reached', () => {
		store();
		wholeQuiz.keep('123456', quiz);
		expect(wholeQuiz.of('123456', 1)).toEqual(quiz);
	});

	it('changes nothing for a quiz played to its end, or another game', () => {
		store();
		wholeQuiz.keep('123456', quiz);
		expect(wholeQuiz.of('123456', 2)).toBeUndefined();
		expect(wholeQuiz.of('654321', 1)).toBeUndefined();
	});

	it('finds it from another tab', () => {
		store();
		store('localStorage');
		wholeQuiz.keep('123456', quiz);
		store();
		expect(wholeQuiz.of('123456', 1)).toEqual(quiz);
	});

	it('does without where storage is blocked', () => {
		for (const name of ['sessionStorage', 'localStorage']) {
			Object.defineProperty(globalThis, name, {
				configurable: true,
				get: () => {
					throw new DOMException('The operation is insecure.', 'SecurityError');
				}
			});
		}
		wholeQuiz.keep('123456', quiz);
		expect(wholeQuiz.of('123456', 1)).toBeUndefined();
	});
});
