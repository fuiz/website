import { afterEach, describe, expect, test } from 'bun:test';
import type { State } from '../src/routes/[[locale]]/play';
import {
	arrived,
	ownAnswer,
	readOwnAnswer,
	withOwnAnswer,
	writeOwnAnswer
} from '../src/routes/[[locale]]/play/ownAnswer';

const slide = (Slide: object, index = 2) => ({ index, count: 5, score: 0, Slide }) as State;
const answered = slide({ MultipleChoice: 'AnswersAnnouncement', answered: [0, 2] });
const kept = ownAnswer('12345', answered, undefined, 1000);

const answerOn = (state: State, now = 2000, code = '12345') => {
	const restored = withOwnAnswer(code, state, kept, now);
	return 'Slide' in restored ? (restored.Slide as Record<string, unknown>) : undefined;
};

describe('own answers', () => {
	test('come back on the results after a refresh, as several picks', () => {
		const results = answerOn(slide({ MultipleChoice: 'AnswersResults' }));
		expect(results?.answered).toEqual([0, 2]);
		expect(results?.answer_mode).toBe('MultipleAnswers');
	});

	test('stay off other questions, other games and later games', () => {
		expect(answerOn(slide({ MultipleChoice: 'AnswersResults' }, 3))?.answered).toBeUndefined();
		expect(answerOn(slide({ Poll: 'AnswersResults' }))?.answered).toBeUndefined();
		const results = slide({ MultipleChoice: 'AnswersResults' });
		expect(answerOn(results, 2000, '54321')?.answered).toBeUndefined();
		expect(answerOn(results, 9e9)?.answered).toBeUndefined();
	});

	test('stay off a question that is not open yet', () => {
		expect(answerOn(slide({ MultipleChoice: 'QuestionAnnouncement' }))?.answered).toBeUndefined();
	});

	test('keep the time they were first given', () => {
		const results = slide({ MultipleChoice: 'AnswersResults', answered: [0, 2] });
		expect(ownAnswer('12345', results, kept, 50_000)?.at).toBe(1000);
	});

	test('sent right before a drop may not have arrived', () => {
		if (kept === undefined) throw new Error('nothing kept');
		expect(arrived(kept, 3000)).toBe(false);
		expect(arrived(kept, 30_000)).toBe(true);
	});

	test('are nothing before there is one', () => {
		expect(
			ownAnswer('12345', slide({ Poll: 'AnswersAnnouncement' }), undefined, 0)
		).toBeUndefined();
	});
});

describe('where own answers are kept', () => {
	const areas = ['sessionStorage', 'localStorage'] as const;

	function install(name: (typeof areas)[number]) {
		const stored = new Map<string, string>();
		const value = {
			getItem: (key: string) => stored.get(key) ?? null,
			setItem: (key: string, text: string) => void stored.set(key, text),
			removeItem: (key: string) => void stored.delete(key)
		};
		Object.defineProperty(globalThis, name, { configurable: true, value });
	}

	afterEach(() => {
		for (const name of areas) Reflect.deleteProperty(globalThis, name);
	});

	test('a tab closed by mistake finds them in the next one', () => {
		for (const name of areas) install(name);
		writeOwnAnswer(kept);
		install('sessionStorage');
		expect(readOwnAnswer()).toEqual(kept);
	});

	test('a tab still open goes by its own', () => {
		for (const name of areas) install(name);
		if (kept === undefined) throw new Error('nothing kept');
		writeOwnAnswer(kept);
		localStorage.setItem('own_answer', JSON.stringify({ ...kept, code: '54321' }));
		expect(readOwnAnswer()).toEqual(kept);
		writeOwnAnswer(undefined);
		expect(readOwnAnswer()).toBeUndefined();
	});

	test('nothing breaks where storage is blocked', () => {
		writeOwnAnswer(kept);
		expect(readOwnAnswer()).toBeUndefined();
	});
});
