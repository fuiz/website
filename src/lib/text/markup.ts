/**
 * The few marks a question or an answer can have in its text:
 *
 * - `**bold**`
 * - `` `code` ``, or three of them around several lines
 * - `$$x^2$$` for maths, in LaTeX
 *
 * They only count around something, without a space inside them, so that `2 ** 3` and a price in
 * `$` stay as they are. A backslash ahead of a mark leaves it as it is written.
 */
export type Piece =
	| { kind: 'text'; text: string }
	| { kind: 'bold'; pieces: Piece[] }
	| { kind: 'code'; text: string; isBlock: boolean }
	| { kind: 'maths'; text: string };

const MARKS = new RegExp(
	[
		/\\([*`$])/, // left as it is
		/```(?:[\w+#-]*\n)?([\s\S]+?)```/, // code of several lines, with the name of its language
		/`([^`\n]+)`/,
		/\$\$(?!\s)([^$]+?)(?<!\s)\$\$/,
		/\*\*(?![\s*])([^\n]+?)(?<!\s)\*\*(?!\*)/
	]
		.map(({ source }) => source)
		.join('|'),
	'g'
);

/** Whether a text can have any marks, which nearly none have. */
export const mayHaveMarks = (text: string) => /[`]|\*\*|\$\$|\\[*$]/.test(text);

function read(text: string, inBold: boolean): Piece[] {
	const pieces: Piece[] = [];
	const add = (words: string) => {
		const last = pieces.at(-1);
		if (last?.kind === 'text') last.text += words;
		else if (words) pieces.push({ kind: 'text', text: words });
	};
	let end = 0;
	for (const match of text.matchAll(MARKS)) {
		const [whole, plain, block, code, maths, bold] = match;
		add(text.slice(end, match.index));
		end = match.index + whole.length;
		if (plain !== undefined) add(plain);
		else if (block !== undefined) {
			const lines = block.replace(/^\n+|\s+$/g, '');
			pieces.push({ kind: 'code', text: lines, isBlock: lines.includes('\n') });
		} else if (code !== undefined) pieces.push({ kind: 'code', text: code, isBlock: false });
		else if (maths !== undefined) pieces.push({ kind: 'maths', text: maths });
		else if (inBold) add(whole);
		else pieces.push({ kind: 'bold', pieces: read(bold, true) });
	}
	add(text.slice(end));
	return pieces;
}

/** A text taken apart by its marks */
export function piecesOf(text: string): Piece[] {
	return mayHaveMarks(text) ? read(text, false) : [{ kind: 'text', text }];
}

/** What the commands for the signs of maths look like, for where only plain text can go */
const SIGNS: Record<string, string> = {
	times: '×',
	cdot: '·',
	div: '÷',
	pm: '±',
	neq: '≠',
	ne: '≠',
	leq: '≤',
	le: '≤',
	geq: '≥',
	ge: '≥',
	approx: '≈',
	infty: '∞',
	degree: '°',
	circ: '°',
	pi: 'π',
	theta: 'θ',
	alpha: 'α',
	beta: 'β',
	gamma: 'γ',
	delta: 'δ',
	Delta: 'Δ',
	lambda: 'λ',
	mu: 'μ',
	sigma: 'σ',
	phi: 'φ',
	omega: 'ω',
	Omega: 'Ω',
	sum: '∑',
	int: '∫',
	in: '∈',
	notin: '∉',
	cup: '∪',
	cap: '∩',
	subset: '⊂',
	to: '→',
	rightarrow: '→',
	Rightarrow: '⇒',
	angle: '∠',
	perp: '⊥',
	parallel: '∥',
	quad: ' '
};

const GROUP = '\\{((?:[^{}]|\\{[^{}]*\\})*)\\}';
const HIGH: Record<string, string> = {
	0: '⁰',
	1: '¹',
	2: '²',
	3: '³',
	4: '⁴',
	5: '⁵',
	6: '⁶',
	7: '⁷',
	8: '⁸',
	9: '⁹',
	'-': '⁻',
	n: 'ⁿ'
};
/** Kept together wherever it has more than one part */
const whole = (text: string) => (/^[\p{L}\p{N}.,]*$/u.test(text) ? text : `(${text})`);

/** Maths as near as plain text gets to it: `\frac{1}{2}` as `1/2` */
export function plainMaths(latex: string): string {
	let text = latex;
	// From the inside out, as one may be inside another
	for (let depth = 0; depth < 5; depth++) {
		const before = text;
		text = text
			.replace(
				new RegExp(`\\\\[dt]?frac\\s*${GROUP}\\s*${GROUP}`, 'g'),
				(_, above: string, below: string) => `${whole(above)}/${whole(below)}`
			)
			.replace(
				new RegExp(`\\\\sqrt(?:\\[([^\\]]*)\\])?\\s*${GROUP}`, 'g'),
				(_, root: string | undefined, of: string) =>
					`${[...(root ?? '')].map((sign) => HIGH[sign] ?? sign).join('')}√${whole(of)}`
			)
			.replace(new RegExp(`\\\\(?:text|mathrm|mathbf|operatorname)\\s*${GROUP}`, 'g'), '$1');
		if (text === before) break;
	}
	return text
		.replace(
			/\\([a-zA-Z]+)(\s?)/g,
			// Between two numbers a sign is easier to read with its spaces: "2 × 3"
			(_, name: string, space: string) =>
				(SIGNS[name] ?? name) + (/^[×·÷±≠≤≥≈→⇒∈∉∪∩⊂⊥∥]$/.test(SIGNS[name] ?? '') ? space : '')
		)
		.replace(new RegExp(`\\^(?:${GROUP}|(.))`, 'g'), (_, group?: string, sign?: string) => {
			const power = group ?? sign ?? '';
			const signs = [...power];
			if (power === '°') return power;
			return signs.every((s) => s in HIGH)
				? signs.map((s) => HIGH[s]).join('')
				: `^${whole(power)}`;
		})
		.replace(/\\[,;:! ]/g, ' ')
		.replace(/\\([%#&_{}$])/g, '$1')
		.replace(/[{}]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/** A text without its marks, for where only plain text can go: names, files, and measuring it */
export function plainText(text: string): string {
	if (!mayHaveMarks(text)) return text;
	const plain = (pieces: Piece[]): string =>
		pieces
			.map((piece) => {
				if (piece.kind === 'bold') return plain(piece.pieces);
				return piece.kind === 'maths' ? plainMaths(piece.text) : piece.text;
			})
			.join('');
	return plain(read(text, false));
}

/** Whether a place in a text is in code of several lines, where a new line stays one */
export const isInCodeBlock = (text: string, at: number): boolean =>
	(text.slice(0, at).match(/```/g)?.length ?? 0) % 2 === 1;
