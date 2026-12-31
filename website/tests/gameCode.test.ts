import { describe, expect, test } from 'bun:test';
import { readGameCode } from '$lib/game/connection';

describe('readGameCode', () => {
	test('drops the spaces and dashes people split a code with', () => {
		expect(readGameCode(' 123 45 ')).toBe('12345');
		expect(readGameCode('123-45')).toBe('12345');
	});

	test('reads the digits of other keyboards', () => {
		expect(readGameCode('١٢٣٤٥')).toBe('12345');
		expect(readGameCode('۱۲۳۴۵')).toBe('12345');
		expect(readGameCode('१२३४५')).toBe('12345');
		expect(readGameCode('１２３４５')).toBe('12345');
	});

	test('finds the code in a pasted invitation', () => {
		expect(readGameCode('https://fuiz.org/ar/play?code=12345')).toBe('12345');
		expect(readGameCode('Join: https://fuiz.org/play?x=1&code=12345#top')).toBe('12345');
	});

	test('finds the code in a message', () => {
		expect(readGameCode('The code is 12345, see you at 9')).toBe('12345');
		expect(readGameCode('代码是12345')).toBe('12345');
		expect(readGameCode('الرمز ١٢٣٤٥')).toBe('12345');
	});

	test('has nothing to read in an empty code', () => {
		expect(readGameCode(' ')).toBe('');
	});
});
