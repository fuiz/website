import { describe, expect, test } from 'bun:test';
import { letters, longestRun, longestWord } from '../src/lib/ui/textWidth';

describe('how wide a text is', () => {
	test('plain letters count one each', () => {
		expect(letters('Hà Nội!')).toBe(7);
	});

	test('marks over a letter take no room', () => {
		expect(letters('ที่นี่')).toBe(2);
		expect(letters('زُحَل')).toBe(3);
	});

	test('Japanese and emoji are twice as wide, however they are put together', () => {
		expect(letters('徳川')).toBe(4);
		expect(letters('👨‍👩‍👧‍👦🇫🇷')).toBe(4);
	});
});

describe('the longest word', () => {
	test('is between spaces', () => {
		expect(longestWord('The largest planet')).toBe(7);
		expect(longestWord('')).toBe(1);
	});

	test('Japanese can be broken anywhere', () => {
		expect(longestWord('江戸幕府を開いた人物は誰')).toBe(2);
		expect(longestWord('答えはJupiterです')).toBe(7);
	});

	test('Thai is broken between its words', () => {
		const text = 'ประเทศไทยเมื่อปีพุทธศักราชสองพัน';
		expect(longestWord(text)).toBeLessThan(letters(text) / 2);
	});
});

test('text kept whole counts up to its next space', () => {
	expect(longestRun('ดาวเสาร์ที่มีวงแหวน')).toBeGreaterThan(longestWord('ดาวเสาร์ที่มีวงแหวน'));
	expect(longestRun('木星是 火星')).toBe(6);
	expect(longestRun('a long walk')).toBe(4);
});
