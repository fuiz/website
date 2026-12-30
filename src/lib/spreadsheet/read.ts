/** What the cells of a spreadsheet say, row by row */
export type Rows = string[][];

/** Windows programs save text in their own ways, which would come out garbled read as any other. */
export function decodeText(bytes: Uint8Array): string {
	if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
	if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

/** What parts the cells: a comma, a tab, or a semicolon where the comma is in numbers */
function separatorOf(text: string): string {
	const said = /^sep=(.)\r?\n/i.exec(text);
	if (said) return said[1];
	// Those inside a quoted cell are part of it
	const start = text.slice(0, 5000).replace(/"[^"]*"/g, '');
	const count = (sign: string) => start.split(sign).length;
	return [',', ';', '\t'].reduce((best, sign) => (count(sign) > count(best) ? sign : best));
}

export function readCsv(text: string): Rows {
	const separator = separatorOf(text);
	const rows: Rows = [];
	let row: string[] = [];
	let cell = '';
	let isQuoted = false;
	const source = text.replace(/^sep=.\r?\n/i, '');
	for (let i = 0; i < source.length; i++) {
		const sign = source[i];
		if (isQuoted) {
			if (sign !== '"') cell += sign;
			else if (source[i + 1] === '"') cell += source[++i];
			else isQuoted = false;
		} else if (sign === '"' && cell.trim() === '') {
			cell = '';
			isQuoted = true;
		} else if (sign === separator) {
			row.push(cell);
			cell = '';
		} else if (sign === '\n' || sign === '\r') {
			if (sign === '\r' && source[i + 1] === '\n') i++;
			rows.push([...row, cell]);
			row = [];
			cell = '';
		} else cell += sign;
	}
	if (cell || row.length) rows.push([...row, cell]);
	return rows;
}

// Read with patterns, as these files are written by programs and only a few tags of them matter.

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decodeXml = (text: string) =>
	text
		.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => {
			if (name) return NAMED[name] ?? whole;
			const code = hex ? Number.parseInt(hex, 16) : Number(decimal);
			return code <= 0x10ffff ? String.fromCodePoint(code) : '';
		})
		// Excel's own way to write a sign that XML can't hold
		.replace(/_x([\dA-F]{4})_/g, (_, hex) => {
			const sign = String.fromCharCode(Number.parseInt(hex, 16));
			return sign === '\r' ? '' : sign;
		});

/** Every one of a tag, which may have a prefix, with what is in it */
function* tags(xml: string, name: string): Generator<{ attributes: string; inside: string }> {
	const pattern = new RegExp(
		`<(?:\\w+:)?${name}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`,
		'g'
	);
	for (const [, attributes = '', inside = ''] of xml.matchAll(pattern)) {
		yield { attributes, inside };
	}
}

const attribute = (attributes: string, name: string): string | undefined => {
	const found = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attributes);
	return found ? decodeXml(found[1] ?? found[2]) : undefined;
};

/** The text of a cell, whose words may be split by how they look */
const textIn = (xml: string) =>
	[...tags(xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')]
		.map(({ inside }) => decodeXml(inside))
		.join('');

type NumberShape = 'plain' | 'percent' | 'date';

/** How each style of cell shows a number: 0.5 may be there as 50%, and a day as how many days in */
function numberShapes(styles: string): NumberShape[] {
	const own = new Map<string, string>();
	for (const { attributes } of tags(styles, 'numFmt')) {
		own.set(attribute(attributes, 'numFmtId') ?? '', attribute(attributes, 'formatCode') ?? '');
	}
	const [cells] = tags(styles, 'cellXfs');
	return [...tags(cells?.inside ?? '', 'xf')].map(({ attributes }) => {
		const id = attribute(attributes, 'numFmtId') ?? '0';
		// Without the words in it, and what is in brackets
		const format = (own.get(id) ?? '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
		if (id === '9' || id === '10' || format.includes('%')) return 'percent';
		const isDate = (Number(id) >= 14 && Number(id) <= 17) || id === '22' || /[dy]/i.test(format);
		return isDate ? 'date' : 'plain';
	});
}

function showNumber(written: string, shape: NumberShape, from1904: boolean): string {
	const number = Number(written);
	if (!Number.isFinite(number)) return written;
	// As Excel does: 0.1 + 0.2 is kept with what the computer adds to it
	const tidy = (value: number) => String(Number(value.toPrecision(15)));
	if (shape === 'percent') return `${tidy(number * 100)}%`;
	if (shape === 'date') {
		const day = new Date(Date.UTC(from1904 ? 1904 : 1899, from1904 ? 0 : 11, from1904 ? 1 : 30));
		day.setUTCDate(day.getUTCDate() + Math.floor(number));
		if (Number.isNaN(day.getTime())) return written;
		return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(day);
	}
	return tidy(number);
}

/** `C12` is in the third column, which is 2 */
function columnOf(place: string): number {
	let column = 0;
	for (const letter of /^[A-Z]*/.exec(place)?.[0] ?? '') {
		column = column * 26 + letter.charCodeAt(0) - 64;
	}
	return column - 1;
}

/** Wider or longer than any quiz: a cell can say it is anywhere */
const MAX_COLUMNS = 100;
const MAX_ROWS = 5000;

/** The first sheet with anything on it, of an `.xlsx`, given the texts of the files inside it */
export async function readXlsx(
	paths: string[],
	open: (path: string) => Promise<string>
): Promise<Rows> {
	const path = (name: RegExp) => paths.find((path) => name.test(path));
	const read = async (path: string | undefined) => (path ? await open(path) : '');
	const [workbook, links, shared, styles] = await Promise.all(
		[
			/^xl\/workbook\.xml$/i,
			/^xl\/_rels\/workbook\.xml\.rels$/i,
			/^xl\/sharedStrings\.xml$/i,
			/^xl\/styles\.xml$/i
		].map((name) => read(path(name)))
	);
	const texts = [...tags(shared, 'si')].map(({ inside }) => textIn(inside));
	const shapes = numberShapes(styles);
	const from1904 = /date1904\s*=\s*["'](?:1|true)/.test(workbook);

	// In the order of the tabs, which isn't that of the files
	const targets = new Map(
		[...tags(links, 'Relationship')].map(({ attributes }) => [
			attribute(attributes, 'Id'),
			attribute(attributes, 'Target')
		])
	);
	const listed = [...tags(workbook, 'sheet')]
		.map(({ attributes }) => targets.get(attribute(attributes, '(?:\\w+:)?id')))
		.map((target) => target && (target.startsWith('/') ? target.slice(1) : `xl/${target}`))
		.filter((target): target is string => target !== undefined && paths.includes(target));
	const sheets = listed.length
		? listed
		: paths.filter((name) => /^xl\/worksheets\/[^/]+\.xml$/i.test(name));

	for (const sheet of sheets) {
		const rows: Rows = [];
		for (const { inside } of tags(await open(sheet), 'row')) {
			if (rows.length === MAX_ROWS) break;
			const row: string[] = [];
			for (const { attributes, inside: content } of tags(inside, 'c')) {
				const place = attribute(attributes, 'r');
				const column = place ? columnOf(place) : row.length;
				if (column < 0 || column >= MAX_COLUMNS) continue;
				const type = attribute(attributes, 't');
				const [value] = tags(content, 'v');
				const written = decodeXml(value?.inside ?? '');
				while (row.length < column) row.push('');
				if (type === 's') row[column] = texts[Number(written)] ?? '';
				else if (type === 'inlineStr') row[column] = textIn(content);
				else if (type === 'b') row[column] = written === '1' ? 'True' : 'False';
				else if (type === 'e') row[column] = '';
				else if (type === 'str' || type === 'd' || !written) row[column] = written;
				else {
					const shape = shapes[Number(attribute(attributes, 's') ?? 0)] ?? 'plain';
					row[column] = showNumber(written, shape, from1904);
				}
			}
			rows.push(row);
		}
		if (rows.some((row) => row.some((cell) => cell.trim()))) return rows;
	}
	return [];
}
