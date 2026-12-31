/**
 * Where fuizzes live in the library repository.
 *
 * Each fuiz is a directory named by its id (a UUID) holding config.toml and its images.
 * Fuiz directories can sit at the top level or inside grouping directories of any depth:
 *
 *   community/{uuid}/config.toml            submitted through the website
 *   generated/{source}/{uuid}/config.toml   generated in bulk, grouped by source
 *
 * A directory named by a UUID is a fuiz; any other directory groups fuizzes.
 */

/** Where fuizzes submitted through the website go */
export const COMMUNITY_DIRECTORY = 'community';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether a directory name is a fuiz id */
export const isFuizId = (name: string) => UUID.test(name);

/** The id of the fuiz in a fuiz directory ("generated/math/abc" -> "abc") */
export const fuizIdOf = (directory: string) => directory.split('/').at(-1) ?? directory;

/** The fuiz directory a file belongs to, if any ("community/abc/config.toml" -> "community/abc") */
export function fuizDirectoryOf(file: string): string | undefined {
	const parts = file.split('/');
	const index = parts.findIndex(isFuizId);
	// a fuiz's own files are directly inside its directory
	return index >= 0 && index < parts.length - 1 ? parts.slice(0, index + 1).join('/') : undefined;
}

/** Fuiz directories touched by a list of changed files */
export function fuizDirectories(files: string[]): string[] {
	return [...new Set(files.map(fuizDirectoryOf).filter((d) => d !== undefined))];
}

/** Every fuiz directory under `root`, given a way to list the subdirectories of a directory */
export async function findFuizDirectories(
	listDirectories: (path: string) => Promise<string[]>,
	root = ''
): Promise<string[]> {
	const found: string[] = [];
	for (const directory of await listDirectories(root)) {
		if (isFuizId(fuizIdOf(directory))) found.push(directory);
		else if (!fuizIdOf(directory).startsWith('.')) {
			found.push(...(await findFuizDirectories(listDirectories, directory)));
		}
	}
	return found;
}
