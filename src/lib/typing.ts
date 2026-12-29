import { getLocale } from './paraglide/runtime.js';

/** Text for a field of one line: pasted lines follow each other with a space between. */
export function oneLine(text: string): string {
	return text.replace(/\s*[\r\n]+\s*$/, '').replace(/[^\S\r\n]*[\r\n]+\s*/g, ' ');
}

/** Marks that start the lines of a list, like `•` or `-`. */
const bullet = /^[-•*–·▪◦]\s+/;
const numbering = /^\(?(\p{L}|\d{1,2})[.)]\s+/u;

/**
 * The entries of a list copied from somewhere else, one to a line. Numbering goes only when it
 * counts up over the whole list, so dates like `5. May` stay as they are.
 */
export function splitList(text: string): string[] {
	const lines = text
		.split(/[\r\n]+/)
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
		.trim()
		.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
		.replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
		.replace(/٬/g, '')
		.replace(/٫/g, '.')
		.replace(/^[−–]/, '-');
	if (decimal === '.' && /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(plain)) {
		plain = plain.replaceAll(',', '');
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
