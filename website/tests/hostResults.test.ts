import { describe, expect, it } from 'bun:test';
import { symbolsFrom } from '../src/lib/question-types/order/shared/symbolsFrom';
import { shortlist, tally } from '../src/lib/question-types/type-answer/host/tally';
import { answerKey, isTypedAnswerCorrect } from '../src/lib/question-types/type-answer/shared';

describe('tally', () => {
	it('shows right answers as the host wrote them, most typed first', () => {
		expect(
			tally(
				[
					{ text: 'london', count: 4 },
					{ text: 'paris', count: 2 }
				],
				['Paris', 'Lutetia'],
				false
			)
		).toEqual([
			{ text: 'london', count: 4, correct: false },
			{ text: 'Paris', count: 2, correct: true },
			{ text: 'Lutetia', count: 0, correct: true }
		]);
	});

	it('lists an answer once, however many times the host wrote it', () => {
		expect(tally([], ['Lyon', 'Lyon', ' lyon'], false)).toEqual([
			{ text: 'Lyon', count: 0, correct: true }
		]);
	});

	it('keeps the case apart where it counts', () => {
		expect(tally([{ text: 'paris', count: 3 }], ['Paris'], true)).toEqual([
			{ text: 'paris', count: 3, correct: false },
			{ text: 'Paris', count: 0, correct: true }
		]);
	});
});

describe('typed answers', () => {
	it('takes either apostrophe, whether or not the case counts', () => {
		for (const caseSensitive of [false, true]) {
			expect(isTypedAnswerCorrect('Don\u2019t', ["Don't"], caseSensitive)).toBe(true);
			expect(isTypedAnswerCorrect("Don't", ['Don\u2019t'], caseSensitive)).toBe(true);
			expect(isTypedAnswerCorrect('Dont', ["Don't"], caseSensitive)).toBe(false);
		}
		expect(isTypedAnswerCorrect("don't", ["Don't"], true)).toBe(false);
		expect(isTypedAnswerCorrect(null, ["Don't"], false)).toBe(false);
	});

	it('is compared the way the server does it', () => {
		for (const [typed, meant] of [
			['  New\u00A0 \t York\n', 'New York'],
			['\uFEFFPar\u00ADis\u200B', 'Paris'],
			['An\u200Cn\u200D', 'Ann'],
			['\u22125', '-5'],
			['1914\u201318', '1914-18'],
			['\u{1F468}\u200D\u{1F469}', '\u{1F468}\u200D\u{1F469}'],
			['\u0645\u06CC\u200C\u062E', '\u0645\u06CC\u200C\u062E']
		]) {
			expect(answerKey(typed, true)).toBe(meant);
		}
	});

	it('takes an accent typed after its letter', () => {
		expect(isTypedAnswerCorrect('Cafe\u0301', ['Caf\u00e9'], true)).toBe(true);
	});

	it('counts both apostrophes as the one answer', () => {
		expect(tally([{ text: "don't", count: 3 }], ['Don\u2019t', "Don't"], false)).toEqual([
			{ text: 'Don\u2019t', count: 3, correct: true }
		]);
	});
});

describe('symbolsFrom', () => {
	it('gives every answer the symbol it had while being sorted', () => {
		expect(symbolsFrom(['Dog', 'Whale', 'Mouse'], ['Mouse', 'Dog', 'Whale'])).toEqual([2, 0, 1]);
	});

	it('tells equal answers apart', () => {
		expect(symbolsFrom(['B', 'A', 'A'], ['A', 'A', 'B'])).toEqual([1, 2, 0]);
	});

	it('goes by the right order when the other is not known', () => {
		expect(symbolsFrom(undefined, ['A', 'B'])).toEqual([0, 1]);
		expect(symbolsFrom(['X', 'Y'], ['A', 'B'])).toEqual([0, 1]);
	});
});

describe('shortlist', () => {
	const row = (text: string, count: number, correct = false) => ({ text, count, correct });

	it('leaves out the rarest wrong answers, but never a right one', () => {
		const rows = [row('a', 5), row('b', 4), row('c', 3), row('d', 2), row('right', 0, true)];
		expect(shortlist(rows, 3).map(({ text }) => text)).toEqual(['a', 'b', 'right']);
	});

	it('leaves out nothing to save a single row', () => {
		const rows = [row('a', 5), row('b', 4), row('c', 3)];
		expect(shortlist(rows, 2)).toEqual(rows);
	});
});
