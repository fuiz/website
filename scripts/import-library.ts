/**
 * Imports fuizzes from a local checkout of the library repository straight
 * into the database and blob storage, the way the Git sync would, without any
 * Git provider requests. For self-hosted instances and local development
 * (DB_PROVIDER=sqlite, STORAGE_PROVIDER=filesystem); the schema must exist.
 *
 *   DATABASE_URL=./data/fuiz.db STORAGE_PATH=./data/storage \
 *     bun --preload ./scripts/preload.ts scripts/import-library.ts <library dir> [limit]
 *
 * Fuizzes are dated by their Git history when the directory is a checkout.
 */

import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';
import { createBlobStorage } from '$lib/blob/factory';
import { createDatabase } from '$lib/db';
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

/** Newest commit and the first and last commit dates of a fuiz, from `git log` */
async function history(id: string) {
	const log = await $`git -C ${dir} log --format=%H%x09%cI -- ${id}`.quiet().nothrow().text();
	const lines = log.trim().split('\n').filter(Boolean);
	if (!lines.length) return { sha: null, publishedAt: new Date(), updatedAt: new Date() };
	const [sha, last] = lines[0].split('\t');
	const first = lines.at(-1)?.split('\t')[1] ?? last;
	return { sha, publishedAt: new Date(first), updatedAt: new Date(last) };
}

const entries = await readdir(dir, { withFileTypes: true });
const ids = entries
	.filter((e) => e.isDirectory() && !e.name.startsWith('.'))
	.map((e) => e.name)
	.sort()
	.slice(0, limit ? Number(limit) : undefined);

let done = 0;
let failed = 0;
for (const id of ids) {
	const config = Bun.file(join(dir, id, 'config.toml'));
	if (!(await config.exists())) continue;
	try {
		const existing = await database.getExistingStats(id);
		const commit = await history(id);
		if (existing) commit.publishedAt = new Date(existing.published_at);
		await processFuizConfig(
			id,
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
		console.error(`${id}: ${err}`);
	}
}
console.log(`${done} imported, ${failed} failed`);
