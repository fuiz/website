import { getLocale } from './paraglide/runtime.js';

/** Text for a field of one line: pasted lines follow each other with a space between. */
export function oneLine(text: string): string {
	return text.replace(/\s*[\r\n]+\s*$/, '').replace(/[^\S\r\n]*[\r\n]+\s*/g, ' ');
}

/** Marks that start the lines of a list, like `•` or `-`. */
const bullet = /^[-•*–·▪◦]\s+/;
const numbering = /^\(?(\p{L}|\d{1,2})(?:[.)]\s+|\)(?=\S))/u;

/**
 * The entries of a list copied from somewhere else, one to a line. Numbering goes only when it
 * counts up over the whole list, so dates like `5. May` stay as they are.
 */
export function splitList(text: string): string[] {
	const rows = text.split(/[\r\n]+/).filter((row) => row.trim());
	// A row of a spreadsheet has a tab between its cells
	const lines = (rows.length === 1 ? rows[0].split('\t') : rows)
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
	if (lines.length > 1 && lines.every((line) => bullet.test(line))) {
		return lines.map((line) => line.replace(bullet, ''));
	}
	const marks = lines.map((line) => numbering.exec(line)?.[1].toLowerCase());
	const first = marks[0];
	const counts =
		(first === '1' && marks.every((mark, i) => mark === String(i + 1))) ||
		(first === 'a' && marks.every((mark, i) => mark === String.fromCharCode(97 + i)));
	return lines.length > 1 && counts ? lines.map((line) => line.replace(numbering, '')) : lines;
}

/**
 * A question with its answers, copied as one from somewhere else: the question first, then at
 * least two answers. `undefined` for any other text.
 */
export function splitQuestion(text: string): { title: string; answers: string[] } | undefined {
	const cells = text.split(/[\r\n]+/).filter((row) => row.trim());
	const [first, ...rest] = cells.length === 1 ? cells[0].split('\t') : cells;
	const written = rest.map((line) => line.trim()).filter((line) => line.length > 0);
	if (!first?.trim() || written.length < 2) return undefined;
	const answers = splitList(written.join('\n'));
	const marked = answers.some((answer, i) => answer !== written[i]);
	// The number of the question goes with the marks of its answers, but a date stays as it is
	const title = marked ? first.trim().replace(/^\(?\d{1,3}[.)]\s+/, '') : first.trim();
	return { title, answers };
}

const encoder = new TextEncoder();

/** How long a text is to the game server, which counts some texts in bytes. */
export const byteLength = (text: string): number => encoder.encode(text).length;

/**
 * Takes away what doesn't fit within `max` bytes, right before `end`: where somebody is typing,
 * that is what they just added.
 */
export function fitBytes(text: string, max: number, end = text.length): string {
	let over = byteLength(text) - max;
	if (over <= 0) return text;
	const before = [...text.slice(0, end)];
	while (over > 0 && before.length > 0) over -= byteLength(before.pop() ?? '');
	return fitBytes(before.join('') + text.slice(end), max);
}

function decimalMark(): string {
	const parts = new Intl.NumberFormat(getLocale()).formatToParts(1.5);
	return parts.find(({ type }) => type === 'decimal')?.value ?? '.';
}

/**
 * The number somebody typed, or `undefined` while there is none yet, as after only a minus.
 * Takes the decimal comma and the digits of Arabic keyboards along with the usual ones.
 */
export function parseNumber(text: string, decimal = decimalMark()): number | undefined {
	let plain = text
		.replace(/\s/g, '')
		.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
		.replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
		.replace(/٬/g, '')
		.replace(/٫/g, '.')
		.replace(/^[−–]/, '-');
	if (decimal === '.' && /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(plain)) {
		plain = plain.replaceAll(',', '');
	}
	// "1.000" is a thousand where the comma marks the decimals, but "0.125" can't be
	if (decimal === ',' && /^[+-]?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(plain)) {
		plain = plain.replaceAll('.', '');
	}
	plain = plain.replace(',', '.');
	return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : undefined;
}

let lastId = 0;

/** An id for a question or an answer. Two made in the same instant still differ. */
export function newId(): number {
	lastId = Math.max(Date.now(), lastId + 1);
	return lastId;
}
