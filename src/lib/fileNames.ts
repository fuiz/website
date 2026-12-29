/** A title can hold anything, including `/`, which would become a folder inside a zip. */
const ILLEGAL_FILENAME_CHARS = '\\/:*?"<>|';

/** Most systems stop at 255 bytes, and a number or an ending still has to fit. */
const MAX_FILENAME_BYTES = 200;

function fitBytes(name: string): string {
	const bytes = new TextEncoder().encode(name);
	if (bytes.length <= MAX_FILENAME_BYTES) return name;
	// a character cut in half at the end is left out
	return new TextDecoder().decode(bytes.slice(0, MAX_FILENAME_BYTES), { stream: true });
}

/** What a file named after a quiz can be called on any system. */
export function safeFileName(name: string): string {
	const cleaned = [...name]
		.filter((char) => char >= ' ' && !ILLEGAL_FILENAME_CHARS.includes(char))
		.join('')
		// Stripping a character can leave the spaces that surrounded it doubled up.
		.replace(/\s+/g, ' ')
		.trim()
		// A file starting with a dot is hidden.
		.replace(/^[.\s]+/, '');
	return fitBytes(cleaned).trim() || 'fuiz';
}

const imageTypes = new Map([
	['apng', 'image/apng'],
	['avif', 'image/avif'],
	['bmp', 'image/bmp'],
	['gif', 'image/gif'],
	['heic', 'image/heic'],
	['heif', 'image/heif'],
	['jpeg', 'image/jpeg'],
	['jpg', 'image/jpeg'],
	['png', 'image/png'],
	['svg', 'image/svg+xml'],
	['tif', 'image/tiff'],
	['tiff', 'image/tiff'],
	['webp', 'image/webp']
]);

/** The image type a file's name stands for, however its extension is spelled. */
export function imageType(name: string): string | undefined {
	return imageTypes.get(name.split('.').at(-1)?.toLowerCase() ?? '');
}

/**
 * Whether a file in an archive is one somebody put there. Zipping a folder on a Mac adds a
 * `__MACOSX` copy of every file, named like the original with `._` before it.
 */
export function isOwnFile(path: string): boolean {
	const parts = path.split('/');
	return (
		!path.endsWith('/') && parts[0] !== '__MACOSX' && !/^(\._|\.DS_Store$)/.test(parts.at(-1) ?? '')
	);
}

/**
 * The file a quiz means by `url`: the one beside it, as unpacking and zipping again often
 * puts both in a folder, or failing that any with the same name.
 */
export function findBeside(paths: string[], quizPath: string, url: string): string | undefined {
	const folder = quizPath.slice(0, quizPath.lastIndexOf('/') + 1);
	const file = url.split('/').at(-1);
	return (
		paths.find((path) => path === folder + url) ??
		paths.find((path) => path === url) ??
		paths.find((path) => path.split('/').at(-1) === file)
	);
}
