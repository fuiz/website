/**
 * Where sync tasks wait to run (see syncTasks.ts for the tasks themselves).
 *
 *  - On Cloudflare, a Cloudflare Queue (binding SYNC_QUEUE). The queue calls the Worker with
 *    batches of tasks (worker/index.ts), retries a task that hit a rate limit after the pause
 *    GitLab asks for, and moves a task that keeps failing to a dead-letter queue. Nothing
 *    outside the Worker has to keep a sync going.
 *  - Anywhere else, the `sync_queue` table. A long-running server drains it on a timer
 *    (`startSyncWorker`); POST /api/library/sync-queue drains it on request.
 */

import type { Queue } from '@cloudflare/workers-types';
import type { BaseBlobStorage } from '$lib/blob/base';
import type { BaseDatabase, QueuedSync } from '$lib/db/base';
import { type BaseGitClient, RateLimitError } from '$lib/git/base';
import { inBackground } from './syncAuth';
import { botGitClient } from './syncLibrary';
import { type FuizTask, runTask, type SyncDeps, type SyncTask } from './syncTasks';

export interface SyncQueue {
	readonly kind: 'cloudflare' | 'database';
	/** Adds tasks, to run later */
	send(tasks: SyncTask[]): Promise<void>;
}

/** Messages per sendBatch call, Cloudflare's maximum */
const SEND_BATCH = 100;

export class CloudflareSyncQueue implements SyncQueue {
	readonly kind = 'cloudflare';

	constructor(private queue: Queue<SyncTask>) {}

	async send(tasks: SyncTask[]): Promise<void> {
		for (let i = 0; i < tasks.length; i += SEND_BATCH) {
			await this.queue.sendBatch(
				tasks.slice(i, i + SEND_BATCH).map((body) => ({ body, contentType: 'json' as const }))
			);
		}
	}
}

const sleep = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** The fuizzes to sync, one by one: the `sync_queue` table has a row for each */
const fuizTasks = (tasks: SyncTask[]): FuizTask[] =>
	tasks.flatMap((t) => (t.kind === 'fuiz' ? [t] : t.kind === 'fuizzes' ? t.fuizzes : []));

const isInline = (t: SyncTask) => t.kind === 'list' || t.kind === 'sweep';

/**
 * Fuiz tasks wait in the `sync_queue` table. Listing and sweeping have no table of their own:
 * they run as soon as they are sent, in the background, waiting out rate limits, which suits a
 * long-running server (in a Cloudflare request without a queue, it gets the time
 * `background` allows).
 */
export class DatabaseSyncQueue implements SyncQueue {
	readonly kind = 'database';

	constructor(
		private database: BaseDatabase,
		private bucket: BaseBlobStorage,
		private background: (work: Promise<unknown>) => void,
		private client: () => BaseGitClient = botGitClient
	) {}

	async send(tasks: SyncTask[]): Promise<void> {
		await this.database.enqueueSync(fuizTasks(tasks));
		const others = tasks.filter(isInline);
		if (others.length) this.background(this.runInline(others));
	}

	/** Runs listing and sweep tasks one after another, queuing the fuizzes they find */
	private async runInline(pending: SyncTask[]): Promise<void> {
		const deps: SyncDeps = { client: this.client(), bucket: this.bucket, database: this.database };
		while (pending.length) {
			const task = pending[0];
			try {
				const { next } = await runTask(task, deps);
				pending.shift();
				pending.push(...next.filter(isInline));
				await this.database.enqueueSync(fuizTasks(next));
			} catch (err) {
				if (!(err instanceof RateLimitError)) throw err;
				await sleep(err.retryAfterSeconds);
			}
		}
	}
}

export type DrainResult = {
	synced: number;
	unchanged: number;
	deleted: number;
	failed: { path: string; error: string }[];
	/** Entries still waiting after this drain */
	pending: number;
	/** Seconds until GitLab accepts requests again, when the drain stopped at a rate limit */
	rateLimited?: number;
};

const asTask = (item: QueuedSync): FuizTask => ({
	kind: 'fuiz',
	path: item.path,
	commit_sha: item.commit_sha,
	commit_date: item.commit_date,
	tree_sha: item.tree_sha,
	force: item.force
});

/**
 * Syncs fuizzes from the `sync_queue` table until it is empty, `seconds` have passed, or
 * GitLab rate limits the sync. A failed fuiz stays queued and is retried on later drains,
 * up to MAX_SYNC_ATTEMPTS times; a rate limit doesn't count as a failure.
 */
export async function drainSyncQueue(
	bucket: BaseBlobStorage,
	database: BaseDatabase,
	{
		seconds = 20,
		concurrency = 4,
		client = botGitClient()
	}: { seconds?: number; concurrency?: number; client?: BaseGitClient } = {}
): Promise<DrainResult> {
	const deadline = Date.now() + seconds * 1000;
	const result: DrainResult = { synced: 0, unchanged: 0, deleted: 0, failed: [], pending: 0 };
	const deps: SyncDeps = { client, bucket, database };
	// Entries handled in this drain, so a failing one isn't retried in a tight loop
	const seen = new Set<string>();
	const running = () => Date.now() < deadline && result.rateLimited === undefined;

	const syncOne = async (item: QueuedSync) => {
		try {
			const { outcome } = await runTask(asTask(item), deps);
			if (outcome !== 'listed' && outcome !== 'swept') result[outcome]++;
			await database.finishQueuedSync(item);
		} catch (err) {
			if (err instanceof RateLimitError) {
				result.rateLimited = Math.max(result.rateLimited ?? 0, err.retryAfterSeconds);
				return;
			}
			console.error(`Failed to sync fuiz ${item.path}:`, err);
			result.failed.push({ path: item.path, error: String(err) });
			await database.failQueuedSync(item.path, String(err));
		}
	};

	while (running()) {
		const batch = (await database.nextQueuedSyncs(concurrency * 2 + seen.size)).filter(
			(item) => !seen.has(item.path)
		);
		if (batch.length === 0) break;
		// A small pool: a few GitLab requests at a time
		let next = 0;
		const worker = async () => {
			while (next < batch.length && running()) {
				const item = batch[next++];
				seen.add(item.path);
				await syncOne(item);
			}
		};
		await Promise.all(Array.from({ length: concurrency }, worker));
	}

	result.pending = (await database.syncQueueStatus()).pending;
	if (seen.size === 0) return result;
	console.log(
		`Sync drain: ${result.synced} synced, ${result.unchanged} unchanged, ${result.deleted} deleted, ${result.failed.length} failed, ${result.pending} pending` +
			(result.rateLimited ? `, rate limited for ${result.rateLimited}s` : '')
	);
	return result;
}

/**
 * Drains the `sync_queue` table every minute on a long-running server, pausing for as
 * long as GitLab asks when it rate limits the sync.
 */
export function startSyncWorker(database: BaseDatabase, bucket: BaseBlobStorage): void {
	let pausedUntil = 0;
	let draining = false;
	setInterval(async () => {
		if (draining || Date.now() < pausedUntil) return;
		draining = true;
		try {
			const result = await drainSyncQueue(bucket, database, { seconds: 50 });
			if (result.rateLimited) pausedUntil = Date.now() + result.rateLimited * 1000;
		} catch (err) {
			console.error('Sync worker failed:', err);
		} finally {
			draining = false;
		}
	}, 60_000);
}

/**
 * The sync queue for a request: the Cloudflare Queue when the platform has one, else the
 * `sync_queue` table
 */
export function createSyncQueue(
	platform: App.Platform | undefined,
	database: BaseDatabase | undefined,
	bucket: BaseBlobStorage | undefined
): SyncQueue | undefined {
	if (platform?.env?.SYNC_QUEUE) return new CloudflareSyncQueue(platform.env.SYNC_QUEUE);
	if (!database || !bucket) return undefined;
	return new DatabaseSyncQueue(database, bucket, (work) => inBackground(platform, work));
}
