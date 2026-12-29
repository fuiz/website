import { numberLocale } from './numbers';

/** Text for a field of one line: pasted lines follow each other with a space between. */
export function oneLine(text: string): string {
	return text.replace(/\s*[\r\n]+\s*$/, '').replace(/[^\S\r\n]*[\r\n]+\s*/g, ' ');
}

/**
 * Marks that start the lines of a list, like `•` or `-`. Word draws many of its own with letters
 * of a symbol font, and puts a tab behind each.
 */
const bullet = /^(?:[-•*–·▪◦●○■□‣⁃➢✓✔❖\uF000-\uF0FF]\s+|[o§ü]\t\s*)/;
/** The numbers may also be in a column of their own, as in a spreadsheet. */
const numbering = /^\(?(\p{L}|\d{1,2})(?:[.)]\s+|\)(?=\S)|\t\s*)/u;

/**
 * The text of a copied piece. A spreadsheet puts a cell of more than one line in quotes, and
 * doubles those in it, which are none of the author's.
 */
export function copiedText(data: DataTransfer | null): string {
	const text = data?.getData('text/plain') ?? '';
	if (!/<table|data-sheets/i.test(data?.getData('text/html') ?? '')) return text;
	return unquoteCells(text);
}

export function unquoteCells(text: string): string {
	return text.replace(
		/(^|\t|\n)"((?:[^"]|"")*)"(?=\t|\r?\n|$)/g,
		(whole, before: string, cell: string) =>
			/[\r\n\t]/.test(cell) ? before + oneLine(cell).replaceAll('""', '"') : whole
	);
}

/**
 * A text players have to type themselves, with only what a keyboard has: text from Word or a web
 * page can have spaces that are other ones, or take up no room, and would never be matched.
 */
export function typeable(text: string): string {
	return text
		.replace(/[\u00A0\u2000-\u200A\u202F]/g, ' ')
		.replace(/[\u00AD\u200B\u200E\u200F\u2060\uFEFF]/g, '');
}

/**
 * The entries of a list copied from somewhere else, one to a line. Numbering goes only when it
 * counts up over the whole list, so dates like `5. May` stay as they are.
 */
export function splitList(text: string): string[] {
	const rows = text.split(/[\r\n]+/).filter((row) => row.trim());
	// A row of a spreadsheet has a tab between its cells, and an item of a list after its mark
	// ("- 3" is a number)
	const item =
		rows.length === 1 &&
		!/^\s*[-–] +\d/.test(rows[0]) &&
		(bullet.test(rows[0].trim()) || /^\s*\S{1,3}[.)]\t/.test(rows[0]));
	if (item) return [rows[0].trim().replace(bullet, '').replace(numbering, '')];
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
	const parts = new Intl.NumberFormat(numberLocale()).formatToParts(1.5);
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

/**
 * Whether a key is part of composing a word, as in Chinese, where Enter accepts the word and
 * Escape drops it. Safari has ended the composing by then, and only the old key code still tells.
 */
export function composes(event: KeyboardEvent): boolean {
	return event.isComposing || event.keyCode === 229;
}

let lastId = 0;

/** An id for a question or an answer. Two made in the same instant still differ. */
export function newId(): number {
	lastId = Math.max(Date.now(), lastId + 1);
	return lastId;
}
