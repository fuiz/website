/** The server counts a name in bytes, which most scripts need two or three of for a letter. */
const MOST_BYTES = 30;

const encoder = new TextEncoder();

/** The characters people see, so an emoji made of several counts once. */
function characters(text: string): string[] {
	if (typeof Intl.Segmenter !== 'function') return Array.from(text);
	return Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);
}

/** How many characters have to go from the end of a name before the server takes it. */
export function charactersOver(name: string): number {
	const parts = characters(name);
	let bytes = 0;
	const fits = parts.findIndex((part) => {
		bytes += encoder.encode(part).length;
		return bytes > MOST_BYTES;
	});
	return fits === -1 ? 0 : parts.length - fits;
}
