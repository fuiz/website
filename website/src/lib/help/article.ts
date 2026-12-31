/**
 * Reads the articles, `articles/<language>/<slug>.md`. What can be in one is in the README.
 * Everything between braces is looked up by whoever reads it, so that buttons go by the names they
 * have on the screen.
 */

/** A piece of a sentence */
export type Piece = { text: string; bold?: true; code?: true; to?: string };

/** One of several things by their names, with a sentence or two about it */
export type Entry = { id: string; name: string; english: string; pieces: Piece[] };

export type Block =
	| { kind: 'heading'; id: string; text: string }
	| { kind: 'text'; pieces: Piece[] }
	| { kind: 'list'; items: Piece[][] }
	| { kind: 'entries'; entries: Entry[] }
	/** A component in `pictures/` */
	| { kind: 'picture'; name: string };

export type Written = { fields: Record<string, string>; blocks: Block[] };

/** What stands for something between braces, in the language of the article or in English */
export type LookUp = (key: string, inputs: Record<string, string>, english: boolean) => string;

const heading = /^(##|###) (.+) \{#([\w-]+)\}$/;

export function readArticle(source: string, lookUp: LookUp): Written {
	const fill = (text: string, english = false) =>
		text.replace(/\{([\w:-]+)((?: \w+="[^"]*")*)\}/g, (_, key: string, inputs: string) =>
			lookUp(
				key,
				Object.fromEntries([...inputs.matchAll(/(\w+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
				english
			)
		);

	const piecesOf = (text: string): Piece[] =>
		text
			.replace(/\s*\n\s*/g, ' ')
			.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/)
			.filter(Boolean)
			.map((piece) => {
				const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(piece);
				if (link) return { text: fill(link[1]), to: link[2] };
				if (piece.startsWith('**')) return { text: fill(piece.slice(2, -2)), bold: true };
				if (piece.startsWith('`')) return { text: piece.slice(1, -1), code: true };
				return { text: fill(piece) };
			});

	const [top, ...paragraphs] = source.trim().split(/\n\s*\n/);
	const fields = Object.fromEntries(
		top.split('\n').map((line) => {
			const at = line.indexOf(': ');
			return [line.slice(0, at), line.slice(at + 2).trim()];
		})
	);

	const blocks: Block[] = [];
	for (const paragraph of paragraphs) {
		const [first, ...rest] = paragraph.split('\n');
		const named = heading.exec(first);
		const picture = /^\[([\w-]+)\]$/.exec(paragraph);
		if (picture) {
			blocks.push({ kind: 'picture', name: picture[1] });
		} else if (named?.[1] === '##') {
			blocks.push({ kind: 'heading', id: named[3], text: fill(named[2]) });
		} else if (named) {
			const entry = {
				id: named[3],
				name: fill(named[2]),
				english: fill(named[2], true),
				pieces: piecesOf(rest.join('\n'))
			};
			const last = blocks.at(-1);
			if (last?.kind === 'entries') last.entries.push(entry);
			else blocks.push({ kind: 'entries', entries: [entry] });
		} else if (first.startsWith('- ')) {
			blocks.push({
				kind: 'list',
				items: paragraph.split(/\n(?=- )/).map((item) => piecesOf(item.slice(2)))
			});
		} else {
			blocks.push({ kind: 'text', pieces: piecesOf(paragraph) });
		}
	}
	return { fields, blocks };
}

/** A part of an article, to be found: under a heading, or one of the things by their names */
export type Part = {
	/** Where on the page it is. The article itself has none. */
	id?: string;
	title?: string;
	/** The name in English, which people may know a button by */
	also?: string;
	text: string;
};

const textOf = (pieces: Piece[]) => pieces.map(({ text }) => text).join('');

/** The words of an article in its parts. The first is the article itself, with its description. */
export function partsOf({ fields, blocks }: Written): Part[] {
	const parts: Part[] = [{ text: fields.description }];
	for (const block of blocks) {
		if (block.kind === 'heading') {
			parts.push({ id: block.id, title: block.text, text: '' });
		} else if (block.kind === 'entries') {
			for (const { id, name, english, pieces } of block.entries) {
				parts.push({ id, title: name, also: english, text: textOf(pieces) });
			}
		} else if (block.kind !== 'picture') {
			const said = block.kind === 'text' ? [block.pieces] : block.items;
			const part = parts[parts.length - 1];
			part.text = [part.text, ...said.map(textOf)].filter(Boolean).join(' ');
		}
	}
	return parts;
}
