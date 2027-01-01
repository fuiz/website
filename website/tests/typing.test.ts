import { describe, expect, it } from 'bun:test';
import {
	byteLength,
	fitBytes,
	newId,
	oneLine,
	parseNumber,
	shortcutLetter,
	splitList,
	splitQuestion,
	typeable,
	unquoteCells,
	writeNumber
} from '../src/lib/text/typing';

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
		expect(splitList('1- Paris\n2- Rome')).toEqual(['Paris', 'Rome']);
	});

	it('knows Arabic letters and digits as marks', () => {
		const cities = ['باريس', 'روما', 'لندن', 'مدريد', 'برلين'];
		const list = (marks: string[]) => marks.map((mark, i) => `${mark} ${cities[i]}`).join('\n');
		expect(splitList(list(['أ)', 'ب)', 'ج)', 'د)', 'هـ)']))).toEqual(cities);
		expect(splitList(list(['أ.', 'ب.', 'ت.', 'ث.', 'ج.']))).toEqual(cities);
		expect(splitList(list(['١-', '٢-', '٣-', '٤-', '٥-']))).toEqual(cities);
		expect(splitList('و) باريس\nب) روما')).toEqual(['و) باريس', 'ب) روما']);
	});

	it('knows the marks of Word, and numbers in a column', () => {
		for (const mark of ['\uF0B7', 'o', '§', '●']) {
			expect(splitList(`${mark}\tParis\r\n${mark}\tRome`)).toEqual(['Paris', 'Rome']);
			expect(splitList(`${mark}\tParis`)).toEqual(['Paris']);
		}
		expect(splitList('1.\tParis')).toEqual(['Paris']);
		expect(splitList('1\tParis\n2\tRome')).toEqual(['Paris', 'Rome']);
		expect(splitList('o Paris\no Rome')).toEqual(['o Paris', 'o Rome']);
		expect(splitList('1\t2\t3')).toEqual(['1', '2', '3']);
	});

	it('leaves numbers that are part of the answers', () => {
		expect(splitList('5. May\n9. May')).toEqual(['5. May', '9. May']);
		expect(splitList('-5\n-3')).toEqual(['-5', '-3']);
		expect(splitList('- 3')).toEqual(['- 3']);
	});
});

describe('splitQuestion', () => {
	it('tells a question from its answers', () => {
		const expected = { title: 'Capital of France?', answers: ['Paris', 'Rome'] };
		expect(splitQuestion('1. Capital of France?\n a) Paris\n b) Rome\n')).toEqual(expected);
		expect(splitQuestion('Capital of France?\tParis\tRome')).toEqual(expected);
	});
	it('leaves other text alone', () => {
		expect(splitQuestion('Capital of\nFrance?')).toBeUndefined();
		expect(splitQuestion('Which city in\nFrance has the\nEiffel tower')).toBeUndefined();
		expect(splitQuestion('Which city in\nFrance has the\nEiffel tower?')).toBeUndefined();
		expect(splitQuestion('5. May is:\nPublic\nNormal')?.title).toBe('5. May is:');
	});
	it('joins a question of more than one line', () => {
		const expected = { title: 'Capital of France?', answers: ['Paris', 'Rome'] };
		expect(splitQuestion('Capital of\nFrance?\nParis\nRome')).toEqual(expected);
		expect(splitQuestion('4. Capital of\nFrance?\n- Paris\n- Rome')).toEqual(expected);
	});
	it('takes the cells of a row as answers', () => {
		expect(splitList('Paris\tRome\t\tBerlin')).toEqual(['Paris', 'Rome', 'Berlin']);
	});
});

describe('unquoteCells', () => {
	it('takes the quotes a spreadsheet puts around a cell of two lines', () => {
		expect(unquoteCells('"Two\nlines"\tParis\t"so called"')).toBe('Two lines\tParis\t"so called"');
		expect(unquoteCells('"The ""big""\r\none"\r\n')).toBe('The "big" one\r\n');
		expect(unquoteCells('"Hello"')).toBe('"Hello"');
	});
});

describe('typeable', () => {
	it('has only what can be typed', () => {
		expect(typeable('New\u00a0York\u200b')).toBe('New York');
		expect(typeable('\u22125')).toBe('-5');
		expect(typeable('1914\u20131918')).toBe('1914-1918');
	});
});

describe('fitBytes', () => {
	it('drops what was just typed, a letter at a time', () => {
		expect(fitBytes('abc', 3)).toBe('abc');
		expect(fitBytes('aششb', 4, 3)).toBe('aشb');
		expect(byteLength(fitBytes('🎉'.repeat(9), 10))).toBe(8);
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
		expect(parseNumber('1/2', '.')).toBe(0.5);
		expect(parseNumber('-1 1/4', ',')).toBe(-1.25);
		expect(parseNumber('2/3', '.')).toBe(0.666667);
		expect(parseNumber('1½', '.')).toBe(1.5);
		expect(parseNumber('- ¾', '.')).toBe(-0.75);
		expect(parseNumber('١/٢', '.')).toBe(0.5);
		expect(parseNumber('1/0', '.')).toBeUndefined();
		expect(parseNumber('1/', '.')).toBeUndefined();
	});

	it('reads the commas of either kind of language', () => {
		expect(parseNumber('2,5', '.')).toBe(2.5);
		expect(parseNumber('1,000', '.')).toBe(1000);
		expect(parseNumber('1,125', ',')).toBe(1.125);
		expect(parseNumber('1.000', ',')).toBe(1000);
		expect(parseNumber('0.125', ',')).toBe(0.125);
		expect(parseNumber('1\u202f000', ',')).toBe(1000);
	});

	it('reads back what it writes', () => {
		for (const decimal of [',', '.']) {
			expect(parseNumber(writeNumber(1.125, decimal), decimal)).toBe(1.125);
			expect(parseNumber(writeNumber(-1000, decimal), decimal)).toBe(-1000);
		}
	});

	it('takes wide digits, and nothing endless', () => {
		expect(parseNumber('１２．５', '.')).toBe(12.5);
		expect(parseNumber('9'.repeat(400), '.')).toBeUndefined();
	});

	it('reads Arabic digits', () => {
		expect(parseNumber('٣٫٥', '٫')).toBe(3.5);
	});
});

describe('shortcutLetter', () => {
	it('goes by the place of the key where it has another letter', () => {
		expect(shortcutLetter({ key: 'ئ', code: 'KeyZ' })).toBe('z');
		expect(shortcutLetter({ key: 'Z', code: 'KeyY' })).toBe('z');
		expect(shortcutLetter({ key: 'Enter', code: 'Enter' })).toBe('');
	});
});

describe('newId', () => {
	it('never repeats', () => {
		expect(new Set(Array.from({ length: 50 }, newId)).size).toBe(50);
	});
});
