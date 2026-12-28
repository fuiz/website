/** A title can hold anything, including `/`, which would become a folder inside a zip. */
const ILLEGAL_FILENAME_CHARS = '\\/:*?"<>|';

/** What a file named after a quiz can be called on any system. */
export function safeFileName(name: string): string {
	const cleaned = [...name]
		.filter((char) => char >= ' ' && !ILLEGAL_FILENAME_CHARS.includes(char))
		.join('')
		// Stripping a character can leave the spaces that surrounded it doubled up.
		.replace(/\s+/g, ' ')
		.trim();
	return cleaned || 'fuiz';
}

const imageTypes = new Map([
	['apng', 'image/apng'],
	['avif', 'image/avif'],
	['gif', 'image/gif'],
	['jpeg', 'image/jpeg'],
	['jpg', 'image/jpeg'],
	['png', 'image/png'],
	['svg', 'image/svg+xml'],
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
	return !path.endsWith('/') && parts[0] !== '__MACOSX' && !parts.at(-1)?.startsWith('.');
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
