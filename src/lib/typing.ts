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
 * least two answers. `undefined` for any other text, like a long question that a PDF broke into
 * lines: answers have marks, cells of their own, or a question mark or colon before them.
 */
export function splitQuestion(text: string): { title: string; answers: string[] } | undefined {
	const rows = text.split(/[\r\n]+/).filter((row) => row.trim());
	const trimmed = (lines: string[]) => lines.map((line) => line.trim()).filter((line) => line);
	if (rows.length === 1) {
		const [title, ...answers] = trimmed(rows[0].split('\t'));
		return rows[0].trim() && answers.length > 1 ? { title, answers } : undefined;
	}
	const lines = trimmed(rows);
	for (let at = 1; at < lines.length - 1; at++) {
		const written = lines.slice(at);
		const answers = splitList(written.join('\n'));
		if (answers.every((answer, i) => answer === written[i])) continue;
		// The number of the question goes with the marks of its answers
		const title = lines.slice(0, at).join(' ');
		return { title: title.replace(/^\(?\d{1,3}[.)]\s+/, ''), answers };
	}
	const asked = lines.findIndex((line) => /[?？؟:：]$/.test(line)) + 1;
	if (asked === 0 || lines.length - asked < 2) return undefined;
	return { title: lines.slice(0, asked).join(' '), answers: lines.slice(asked) };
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
	// A Chinese keyboard may write its digits as wide as its letters
	let plain = text
		.normalize('NFKC')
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
	if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(plain)) return undefined;
	const number = Number(plain);
	return Number.isFinite(number) ? number : undefined;
}

/** A number the way `parseNumber` reads it: where "1.125" is a thousand, it has a comma. */
export function writeNumber(value: number, decimal = decimalMark()): string {
	return decimal === ',' ? String(value).replace('.', ',') : String(value);
}

/** The letter of a key pressed for a shortcut, also on a keyboard of Arabic or Cyrillic ones. */
export function shortcutLetter({ key, code }: { key: string; code: string }): string {
	if (/^[a-z]$/i.test(key)) return key.toLowerCase();
	return key.length === 1 ? (/^Key([A-Z])$/.exec(code)?.[1].toLowerCase() ?? '') : '';
}

let lastId = 0;

/** An id for a question or an answer. Two made in the same instant still differ. */
export function newId(): number {
	lastId = Math.max(Date.now(), lastId + 1);
	return lastId;
}
