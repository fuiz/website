import { describe, expect, it } from 'bun:test';
import { newId, oneLine, parseNumber, splitList } from '../src/lib/typing';

describe('oneLine', () => {
	it('keeps the words of pasted lines apart', () => {
		expect(oneLine('First line\nsecond line\n')).toBe('First line second line');
		expect(oneLine('a \r\n\r\n  b')).toBe('a b');
	});

	it('leaves the spaces somebody is typing', () => {
		expect(oneLine('one ')).toBe('one ');
	});
});

describe('splitList', () => {
	it('takes one answer per line, without the marks of a list', () => {
		expect(splitList('Paris\n\n Rome \r\nBerlin')).toEqual(['Paris', 'Rome', 'Berlin']);
		expect(splitList('• Paris\n• Rome')).toEqual(['Paris', 'Rome']);
		expect(splitList('A) Paris\nB) Rome')).toEqual(['Paris', 'Rome']);
		expect(splitList('1. Paris\n2. Rome')).toEqual(['Paris', 'Rome']);
	});

	it('leaves numbers that are part of the answers', () => {
		expect(splitList('5. May\n9. May')).toEqual(['5. May', '9. May']);
		expect(splitList('-5\n-3')).toEqual(['-5', '-3']);
	});
});

describe('parseNumber', () => {
	it('waits for a number', () => {
		for (const text of ['', '-', '.', 'abc', '1e5', '1.2.3']) {
			expect(parseNumber(text, '.')).toBeUndefined();
		}
	});

	it('reads decimals and negative numbers', () => {
		expect(parseNumber('0.5', '.')).toBe(0.5);
		expect(parseNumber('-20', '.')).toBe(-20);
		expect(parseNumber('1.', '.')).toBe(1);
		expect(parseNumber('\u221220', '.')).toBe(-20);
	});

	it('reads the commas of either kind of language', () => {
		expect(parseNumber('2,5', '.')).toBe(2.5);
		expect(parseNumber('1,000', '.')).toBe(1000);
		expect(parseNumber('1,125', ',')).toBe(1.125);
	});

	it('reads Arabic digits', () => {
		expect(parseNumber('٣٫٥', '٫')).toBe(3.5);
	});
});

describe('newId', () => {
	it('never repeats', () => {
		expect(new Set(Array.from({ length: 50 }, newId)).size).toBe(50);
	});
});
