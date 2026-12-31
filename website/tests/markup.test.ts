import { describe, expect, test } from 'bun:test';
import { isInCodeBlock, piecesOf, plainMaths, plainText } from '../src/lib/text/markup';

const text = (words: string) => ({ kind: 'text' as const, text: words });
const code = (words: string, isBlock = false) => ({ kind: 'code' as const, text: words, isBlock });

describe('taking a text apart by its marks', () => {
	test('a text without any stays whole', () => {
		for (const plain of ['', 'What is 2 * 3?', 'It costs $5, not $6', '2 ** 3 ** 2', '**kwargs']) {
			expect(piecesOf(plain)).toEqual([text(plain)]);
			expect(plainText(plain)).toBe(plain);
		}
	});

	test('bold, code and maths', () => {
		expect(piecesOf('Is **this** `x` or $$y^2$$?')).toEqual([
			text('Is '),
			{ kind: 'bold', pieces: [text('this')] },
			text(' '),
			code('x'),
			text(' or '),
			{ kind: 'maths', text: 'y^2' },
			text('?')
		]);
	});

	test('bold can have code and maths in it, and code has nothing but code', () => {
		expect(piecesOf('**a `b` $$c$$**')).toEqual([
			{
				kind: 'bold',
				pieces: [text('a '), code('b'), text(' '), { kind: 'maths', text: 'c' }]
			}
		]);
		expect(piecesOf('`**a** $$b$$`')).toEqual([code('**a** $$b$$')]);
	});

	test('several lines of code, with or without the name of the language', () => {
		const lines = 'if a:\n    b()';
		expect(piecesOf(`What does this do?\n\`\`\`python\n${lines}\n\`\`\``)).toEqual([
			text('What does this do?\n'),
			code(lines, true)
		]);
		expect(piecesOf(`\`\`\`\n${lines}\n\`\`\``)).toEqual([code(lines, true)]);
		expect(piecesOf('```x = 1```')).toEqual([code('x = 1')]);
	});

	test('marks without a partner, or around nothing, are only signs', () => {
		for (const lone of ['a ** b', '**a', 'a`', '$$', '$$ or $$$', '****', '``', '** a **']) {
			expect(plainText(lone)).toBe(lone);
		}
	});

	test('a backslash leaves a mark as it is', () => {
		expect(piecesOf('\\**a\\** and \\`b\\`')).toEqual([text('**a** and `b`')]);
	});
});

test('maths in plain text', () => {
	const cases = {
		'x^2 + y^{10}': 'x² + y¹⁰',
		'\\frac{1}{2}': '1/2',
		'\\frac{a+b}{2}': '(a+b)/2',
		'\\sqrt{16}': '√16',
		'\\sqrt[3]{x+1}': '³√(x+1)',
		'\\frac{\\sqrt{2}}{2}': '(√2)/2',
		'2 \\times 3 \\neq 5': '2 × 3 ≠ 5',
		'2\\pi r': '2πr',
		a_1: 'a_1',
		'90^\\circ': '90°',
		'\\text{speed} = \\frac{d}{t}': 'speed = d/t',
		'2^{n+1}': '2^(n+1)',
		'50\\%': '50%'
	};
	for (const [latex, plain] of Object.entries(cases)) expect(plainMaths(latex)).toBe(plain);
});

test('new lines are only kept in code', () => {
	const written = 'a ```\nb\n``` c';
	expect(isInCodeBlock(written, 1)).toBe(false);
	expect(isInCodeBlock(written, 7)).toBe(true);
	expect(isInCodeBlock(written, written.length)).toBe(false);
});
