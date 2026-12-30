/** A part of an article: under a heading, or about one of several named things */
export type Part = {
	/** Where on the page it is. The article itself has none. */
	id?: string;
	title?: string;
	/** Another name for it: in English, for a button with a name in the language of the page */
	also?: string;
	text: string;
};

/** What an article has in its place of words, read out for the language of the page */
export type Said = {
	message: (key: string, inputs: Record<string, string>) => string;
	/** The same in English */
	english: (key: string, inputs: Record<string, string>) => string;
	/** The message that names a kind of question */
	kind: (key: string) => { name: string; english: string };
	/** Everything else, by how it is written in the article */
	others: Record<string, string | number>;
};

/** Pictures and buttons: all that is in a `<div>`, and those can have more of them inside */
function withoutPictures(markup: string): string {
	let deep = 0;
	let from = 0;
	let kept = '';
	for (const tag of markup.matchAll(/<(\/?)div\b[^>]*>/g)) {
		if (tag[1]) {
			deep--;
			if (deep === 0) from = tag.index + tag[0].length;
		} else {
			if (deep === 0) kept += markup.slice(from, tag.index);
			deep++;
		}
	}
	return kept + markup.slice(from);
}

const messageCall = /^m\.(\w+)\((?:\{([^}]*)\}(, \{ locale: 'en' \})?)?\)$/;

/**
 * The words of an article, from the file it is written in, to search them. Throws at anything in
 * between them that it can't read out, so that no gaps end up in what is found.
 */
export function readArticle(source: string, said: Said): Part[] {
	const inside = /<HelpPage\b[^>]*>([\s\S]*)<\/HelpPage>/.exec(source)?.[1];
	if (inside === undefined) throw new Error('not an article of the help');
	const markup = withoutPictures(inside.replace(/<!--[\s\S]*?-->/g, ''));

	const readOut = (code: string, message = said.message): string => {
		const call = messageCall.exec(code);
		if (call) {
			const inputs = [...(call[2] ?? '').matchAll(/(\w+): '([^']*)'/g)].map(([, k, v]) => [k, v]);
			// A whole sentence is in English like those around it, unlike the name of a button
			return (call[3] ? said.english : message)(call[1], Object.fromEntries(inputs));
		}
		const other = said.others[code];
		if (other === undefined) throw new Error(`can't read out {${code}}`);
		return String(other);
	};
	const words = (piece: string) =>
		piece
			.replace(/<[^>]*>/g, '')
			.replace(/\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, code: string) => readOut(code.trim()))
			.replace(/\s+/g, ' ')
			.trim();

	const parts: Part[] = [];
	const starts = [
		...markup.matchAll(
			/<h2 id="([^"]+)">([^<]+)<\/h2>|<Named id="([^"]+)"[^>]*? name=\{([^>]+)\}\s*>|<Kind of="([^"]+)">/g
		)
	];
	parts.push({ text: /<HelpPage\b[^>]*? description="([^"]+)"/.exec(source)?.[1] ?? '' });
	for (const [i, start] of starts.entries()) {
		const [whole, heading, title, named, name, kind] = start;
		const text = words(markup.slice(start.index + whole.length, starts[i + 1]?.index));
		if (heading) parts.push({ id: heading, title: words(title), text });
		else if (kind) {
			const { name, english } = said.kind(kind);
			parts.push({ id: kind, title: name, also: english, text });
		} else {
			parts.push({ id: named, title: readOut(name), also: readOut(name, said.english), text });
		}
	}
	return parts;
}
