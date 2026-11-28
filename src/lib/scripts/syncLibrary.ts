/**
 * Library sync
 * Syncs fuizzes from the Git repository to the database and blob storage.
 *
 * Nothing syncs the whole library in one request. Webhooks and full syncs add
 * fuizzes to a queue in the database (`enqueueChanged`, `enqueueFullSync`), and
 * `drainSyncQueue` works through it within a time budget, so each request
 * stays within Worker limits however large the library is. A big merge is
 * synced over several drains (`scripts/sync-library.ts` runs them in a loop).
 */

import { parse } from 'smol-toml';
import { mimeTypeToExtension } from '$lib';
import type { BaseBlobStorage } from '$lib/blob/base';
import type { BaseDatabase, QueuedSync } from '$lib/db/base';
import type { BaseGitClient } from '$lib/git/base';
import { createGitClient, getDefaultProvider } from '$lib/git/factory';
import { libraryImageKey, libraryImagePrefix, libraryThumbnailFile } from '$lib/libraryImages';
import { findFuizDirectories, fuizIdOf } from '$lib/libraryPaths';
import { getThumbnail } from '$lib/serverOnlyUtils';
import type { LibraryCover, ReferencingOnlineFuiz, Source } from '$lib/types';
import { type FileSource, storeMediaFromGit } from './imageHandler';

/** Git client with the bot token, for reading the library repository */
export function botGitClient(botToken = process.env.GIT_BOT_TOKEN): BaseGitClient {
	if (!botToken) {
		throw new Error('GIT_BOT_TOKEN is required for sync operations');
	}
	return createGitClient(getDefaultProvider(), { access_token: botToken, token_type: 'Bearer' });
}

/**
 * Delete a fuiz from database and R2 bucket
 */
async function deleteFuiz(
	fuizId: string,
	bucket?: BaseBlobStorage,
	database?: BaseDatabase
): Promise<void> {
	console.log(`Deleting fuiz ${fuizId}`);

	// Delete from database
	try {
		await database?.deleteFuiz(fuizId);
	} catch (err) {
		console.error(`Failed to delete ${fuizId} from database:`, err);
	}

	// Delete from R2 bucket
	try {
		await bucket?.delete(fuizId);
		await deleteImagesExcept(fuizId, new Set(), bucket);
	} catch (err) {
		console.error(`Failed to delete ${fuizId} from R2 bucket:`, err);
	}
}

/**
 * Delete a fuiz's stored images, except the ones it still uses
 */
async function deleteImagesExcept(
	fuizId: string,
	keep: Set<string>,
	bucket?: BaseBlobStorage
): Promise<void> {
	if (!bucket) return;
	const keys = await bucket.listBinary(libraryImagePrefix(fuizId));
	await Promise.all(keys.filter((key) => !keep.has(key)).map((key) => bucket.deleteBinary(key)));
}

const text = (value: unknown, max: number): string | undefined =>
	typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;

/** Attribution as written in the TOML, keeping only well-formed fields and http(s) links */
export function cleanSources(value: unknown): Source[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const sources = value
		.filter((s): s is Record<string, unknown> => typeof s === 'object' && s !== null)
		.map((s): Source | undefined => {
			const title = text(s.title, 300);
			if (!title) return undefined;
			const url = text(s.url, 500);
			return {
				title,
				url: url && /^https?:\/\//.test(url) ? url : undefined,
				license: text(s.license, 60),
				author: text(s.author, 200)
			};
		})
		.filter((s): s is Source => s !== undefined)
		.slice(0, 50);
	return sources.length ? sources : undefined;
}

/** A cover as written in the TOML: `cover = { url = "abc.webp", alt = "..." }` */
export function cleanCover(value: unknown): LibraryCover | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const { url, alt } = value as Record<string, unknown>;
	const file = text(url, 200);
	return file ? { url: file, alt: text(alt, 300) ?? '' } : undefined;
}

export type CommitInfo = {
	sha: string | null;
	publishedAt: Date;
	updatedAt: Date;
};

/**
 * Process and store a fuiz config, read from the fuiz directory `directory` in Git
 */
export async function processFuizConfig(
	fuizId: string,
	directory: string,
	configContent: string,
	client: FileSource,
	bucket: BaseBlobStorage,
	database: BaseDatabase,
	commit: CommitInfo,
	playedCount: number = 0,
	viewCount: number = 0
): Promise<void> {
	const commitSha = commit.sha ?? undefined;
	// Parse TOML
	const fuizConfig = parse(configContent) as ReferencingOnlineFuiz & Record<string, unknown>;

	// Store each image as its own blob and point the slides at it, rather than
	// inlining images as base64: library pages stay small and images get cached
	const stored = await storeMediaFromGit(
		fuizConfig.config,
		client,
		bucket,
		fuizId,
		directory,
		commitSha || 'main',
		commitSha ?? null,
		cleanCover(fuizConfig.cover)
	);
	const processedConfig = stored.config;

	// The thumbnail is the first image itself when small, else a stored copy from Corkboard
	const thumbnail = await getThumbnail(stored.firstImage);
	let thumbnailFile = thumbnail?.file ?? null;
	if (thumbnail?.bytes) {
		thumbnailFile = libraryThumbnailFile(mimeTypeToExtension(thumbnail.contentType) ?? 'png');
		await bucket.putBinary(
			libraryImageKey(fuizId, thumbnailFile),
			thumbnail.bytes,
			thumbnail.contentType
		);
	}

	const sources = cleanSources(fuizConfig.sources);
	const license = text(fuizConfig.license, 60);
	const generated = fuizConfig.generated === true;

	// Store processed config in R2 bucket
	const fullConfig: ReferencingOnlineFuiz = {
		config: processedConfig,
		author: fuizConfig.author,
		language: fuizConfig.language,
		subjects: fuizConfig.subjects,
		grades: fuizConfig.grades,
		keywords: fuizConfig.keywords,
		sources,
		license,
		generated
	};

	await bucket.put(fuizId, JSON.stringify(fullConfig));

	// Images this version no longer uses
	const keep = new Set(stored.keys);
	if (thumbnailFile) keep.add(libraryImageKey(fuizId, thumbnailFile));
	await deleteImagesExcept(fuizId, keep, bucket);

	// Prepare subjects, grades, and keywords as JSON arrays
	const jsonList = (list: string[] | undefined) =>
		list && list.length > 0 ? JSON.stringify(list) : null;

	// One upsert, after everything above succeeded: a failed sync (e.g. GitLab
	// rate limiting) leaves the previous version in the library
	await database.upsertFuiz({
		id: fuizId,
		storage_id: fuizId,
		path: directory,
		title: processedConfig.title,
		author: fuizConfig.author,
		language: fuizConfig.language,
		subjects: jsonList(fuizConfig.subjects),
		grades: jsonList(fuizConfig.grades),
		keywords: jsonList(fuizConfig.keywords),
		slides_count: processedConfig.slides.length,
		thumbnail_file: thumbnailFile,
		thumbnail_alt: thumbnail?.alt || null,
		license: license ?? null,
		generated,
		git_commit_sha: commitSha || null,
		played_count: playedCount,
		view_count: viewCount,
		published_at: commit.publishedAt.toISOString(),
		updated_at: commit.updatedAt.toISOString()
	});
}

/**
 * Sync the fuiz in one directory, keeping the statistics and publish date of an existing entry.
 * Without a commit, uses the latest commit of its config, and skips the fuiz
 * when that is the one already synced (unless `force`).
 */
export async function syncSingleFuiz(
	directory: string,
	client: BaseGitClient,
	bucket: BaseBlobStorage,
	database: BaseDatabase,
	{
		commitSha,
		commitDate,
		force = false
	}: { commitSha?: string; commitDate?: Date; force?: boolean }
): Promise<'synced' | 'unchanged' | 'deleted'> {
	const fuizId = fuizIdOf(directory);
	const configPath = `${directory}/config.toml`;
	const configContentBytes = await client.getFileContent(configPath, commitSha);
	const existing = await database.getExistingStats(fuizId);

	if (!configContentBytes) {
		// A fuiz moved to another directory is synced from there, keeping its statistics
		const movedAway =
			(existing?.path ?? existing?.id) !== directory ||
			(await database.isQueuedElsewhere(fuizId, directory));
		if (movedAway) return 'unchanged';
		await deleteFuiz(fuizId, bucket, database);
		return 'deleted';
	}

	let sha = commitSha;
	let firstDate = commitDate;
	let lastDate = commitDate;
	if (!sha) {
		const info = await client.getFileCommitInfo(configPath);
		if (!force && existing?.git_commit_sha === info.sha) return 'unchanged';
		sha = info.sha;
		firstDate = info.firstCommitDate;
		lastDate = info.lastCommitDate;
	}

	await processFuizConfig(
		fuizId,
		directory,
		new TextDecoder().decode(configContentBytes),
		client,
		bucket,
		database,
		{
			sha,
			// An update keeps the original publish date
			publishedAt: existing ? new Date(existing.published_at) : (firstDate ?? new Date()),
			updatedAt: lastDate ?? new Date()
		},
		existing?.played_count ?? 0,
		existing?.view_count ?? 0
	);

	return 'synced';
}

/** Queues every fuiz directory in the repository; draining skips the unchanged ones */
export async function enqueueFullSync(
	client: BaseGitClient,
	database: BaseDatabase,
	force = false
): Promise<number> {
	const directories = await findFuizDirectories((path) => client.listDirectories(path));
	await database.enqueueSync(
		directories.map((path) => ({ path, commit_sha: null, commit_date: null, force }))
	);
	return directories.length;
}

export type DrainResult = {
	synced: number;
	unchanged: number;
	deleted: number;
	failed: { path: string; error: string }[];
	/** Entries still waiting after this drain */
	pending: number;
};

/**
 * Syncs queued fuizzes until the queue is empty or `seconds` have passed.
 * A failed fuiz stays queued and is retried on later drains, up to
 * MAX_SYNC_ATTEMPTS times.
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
	// Entries handled in this drain, so a failing one isn't retried in a tight loop
	const seen = new Set<string>();

	const syncOne = async (item: QueuedSync) => {
		try {
			const outcome = await syncSingleFuiz(item.path, client, bucket, database, {
				commitSha: item.commit_sha ?? undefined,
				commitDate: item.commit_date ? new Date(item.commit_date) : undefined,
				force: item.force
			});
			result[outcome]++;
			await database.finishQueuedSync(item);
		} catch (err) {
			console.error(`Failed to sync fuiz ${item.path}:`, err);
			result.failed.push({ path: item.path, error: String(err) });
			await database.failQueuedSync(item.path, String(err));
		}
	};

	while (Date.now() < deadline) {
		const batch = (await database.nextQueuedSyncs(concurrency * 2 + seen.size)).filter(
			(item) => !seen.has(item.path)
		);
		if (batch.length === 0) break;
		// A small pool: a few GitLab requests at a time, well under its rate limit
		let next = 0;
		const worker = async () => {
			while (next < batch.length && Date.now() < deadline) {
				const item = batch[next++];
				seen.add(item.path);
				await syncOne(item);
			}
		};
		await Promise.all(Array.from({ length: concurrency }, worker));
	}

	result.pending = (await database.syncQueueStatus()).pending;
	console.log(
		`Sync drain: ${result.synced} synced, ${result.unchanged} unchanged, ${result.deleted} deleted, ${result.failed.length} failed, ${result.pending} pending`
	);
	return result;
}
