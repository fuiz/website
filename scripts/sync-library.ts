/**
 * Starts a full sync of the library on a running site with --full (with --force, also
 * re-processing unchanged fuizzes). On Cloudflare the site's queue runs it and this exits.
 * Elsewhere this works through the site's sync table in batches until nothing is left
 * (the server's sync worker does the same every minute).
 *
 *   GIT_WEBHOOK_SECRET=... bun scripts/sync-library.ts https://fuiz.org [--full] [--force]
 */

const [site, ...flags] = process.argv.slice(2);
const secret = process.env.GIT_WEBHOOK_SECRET;
if (!site || !secret) {
	console.error(
		'usage: GIT_WEBHOOK_SECRET=... bun scripts/sync-library.ts <site> [--full] [--force]'
	);
	process.exit(1);
}

const headers = { Authorization: `Bearer ${secret}` };

async function call<T>(method: string, path: string): Promise<T> {
	for (let attempt = 1; ; attempt++) {
		const response = await fetch(new URL(path, site), { method, headers }).catch(() => undefined);
		if (response?.ok) return (await response.json()) as T;
		if (attempt >= 5) {
			throw new Error(`${method} ${path}: ${response?.status} ${await response?.text()}`);
		}
		await Bun.sleep(attempt * 5000);
	}
}

if (flags.includes('--full')) {
	const force = flags.includes('--force') ? '?force=true' : '';
	const { queue } = await call<{ queue: string }>('POST', `/api/library/manual-sync${force}`);
	if (queue === 'cloudflare') {
		console.log('Full sync started; the Cloudflare Queue runs it (see the Worker logs)');
		process.exit(0);
	}
	console.log('Full sync started');
}

type Drain = {
	synced: number;
	unchanged: number;
	deleted: number;
	failed: { path: string; error: string }[];
	pending: number;
	rateLimited?: number;
};

const totals = { synced: 0, unchanged: 0, deleted: 0, failed: 0 };
for (;;) {
	const drain = await call<Drain>('POST', '/api/library/sync-queue?seconds=25');
	totals.synced += drain.synced;
	totals.unchanged += drain.unchanged;
	totals.deleted += drain.deleted;
	totals.failed += drain.failed.length;
	for (const f of drain.failed) console.error(`  ${f.path}: ${f.error.slice(0, 200)}`);
	console.log(
		`${totals.synced} synced, ${totals.unchanged} unchanged, ${totals.deleted} deleted, ${totals.failed} failures, ${drain.pending} left`
	);
	if (drain.pending === 0) break;
	if (drain.rateLimited) await Bun.sleep(drain.rateLimited * 1000);
	// only retries left, and all of them just failed: wait before trying again
	else if (drain.synced + drain.unchanged + drain.deleted === 0) await Bun.sleep(30_000);
}

const status = await call<{ failed: { path: string; last_error: string | null }[] }>(
	'GET',
	'/api/library/sync-queue'
);
if (status.failed.length) {
	console.log(`\n${status.failed.length} fuizzes gave up after repeated failures:`);
	for (const f of status.failed) console.log(`  ${f.path}: ${f.last_error?.slice(0, 200)}`);
}
