/**
 * Imports fuizzes from a local checkout of the library repository straight
 * into the database and blob storage, the way the Git sync would, without any
 * Git provider requests. For self-hosted instances and local development
 * (DB_PROVIDER=sqlite, STORAGE_PROVIDER=filesystem); the schema must exist.
 *
 *   DATABASE_URL=./data/fuiz.db STORAGE_PATH=./data/storage \
 *     bun --preload ./scripts/preload.ts scripts/import-library.ts <library dir> [limit]
 *
 * When the directory is a checkout, fuizzes are dated by their Git history and record their
 * directory's tree id, so a later full sync from Git skips them.
 */

import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';
import { createBlobStorage } from '$lib/blob/factory';
import { createDatabase } from '$lib/db';
import { findFuizDirectories, fuizIdOf } from '$lib/libraryPaths';
import { processFuizConfig } from '$lib/scripts/syncLibrary';

const [dir, limit] = process.argv.slice(2);
if (!dir) {
	console.error(
		'usage: bun --preload ./scripts/preload.ts scripts/import-library.ts <library dir> [limit]'
	);
	process.exit(1);
}

const database = await createDatabase();
const bucket = await createBlobStorage();
if (!database || !bucket) process.exit(1);

const source = {
	async getFileContent(path: string) {
		const file = Bun.file(join(dir, path));
		return (await file.exists()) ? await file.bytes() : null;
	}
};

/** Newest commit and the first and last commit dates of a fuiz, from `git log` (across moves) */
async function history(directory: string) {
	const log = await $`git -C ${dir} log --follow --format=%H%x09%cI -- ${directory}/config.toml`
		.quiet()
		.nothrow()
		.text();
	const lines = log.trim().split('\n').filter(Boolean);
	if (!lines.length) return { sha: null, publishedAt: new Date(), updatedAt: new Date() };
	const [sha, last] = lines[0].split('\t');
	const first = lines.at(-1)?.split('\t')[1] ?? last;
	return { sha, publishedAt: new Date(first), updatedAt: new Date(last) };
}

/** Tree id of a directory at HEAD, when the library is a checkout */
async function treeSha(directory: string) {
	const sha = await $`git -C ${dir} rev-parse HEAD:${directory}`.quiet().nothrow().text();
	return /^[0-9a-f]{40}$/.test(sha.trim()) ? sha.trim() : null;
}

const subdirectories = async (path: string) =>
	(await readdir(join(dir, path), { withFileTypes: true }))
		.filter((e) => e.isDirectory())
		.map((e) => (path ? `${path}/${e.name}` : e.name));
const directories = (await findFuizDirectories(subdirectories))
	.sort()
	.slice(0, limit ? Number(limit) : undefined);

const PARALLEL = 8;
let done = 0;
let failed = 0;
async function importFuiz(directory: string) {
	const config = Bun.file(join(dir, directory, 'config.toml'));
	if (!(await config.exists())) return;
	const id = fuizIdOf(directory);
	try {
		const existing = await database.getExistingStats(id);
		const commit = { ...(await history(directory)), treeSha: await treeSha(directory) };
		if (existing) commit.publishedAt = new Date(existing.published_at);
		await processFuizConfig(
			id,
			directory,
			await config.text(),
			source,
			bucket,
			database,
			commit,
			existing?.played_count,
			existing?.view_count
		);
		if (++done % 100 === 0) console.log(`${done} imported`);
	} catch (err) {
		failed++;
		console.error(`${directory}: ${err}`);
	}
}

// Several at a time: most of the time goes to reading Git history
let next = 0;
await Promise.all(
	Array.from({ length: PARALLEL }, async () => {
		while (next < directories.length) await importFuiz(directories[next++]);
	})
);
console.log(`${done} imported, ${failed} failed`);
