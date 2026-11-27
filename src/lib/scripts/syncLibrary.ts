/**
 * Library sync script
 * Syncs fuizzes from Git repository to the database
 */

import { parse } from 'smol-toml';
import type { BaseBlobStorage } from '$lib/blob/base';
import type { BaseDatabase } from '$lib/db/base';
import type { BaseGitClient } from '$lib/git/base';
import { createGitClient, getDefaultProvider } from '$lib/git/factory';
import type { OAuthTokens } from '$lib/git/types';
import { libraryImagePrefix } from '$lib/libraryImages';
import { getThumbnail } from '$lib/serverOnlyUtils';
import type { ReferencingOnlineFuiz } from '$lib/types';
import { storeMediaFromGit } from './imageHandler';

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

/**
 * Process and store a fuiz config
 */
async function processFuizConfig(
	fuizId: string,
	configContent: string,
	client: BaseGitClient,
	bucket: BaseBlobStorage,
	database: BaseDatabase,
	commitSha?: string,
	playedCount: number = 0,
	viewCount: number = 0,
	publishedAt?: Date,
	updatedAt?: Date
): Promise<void> {
	// Parse TOML
	const fuizConfig = parse(configContent) as ReferencingOnlineFuiz;

	// Store each image as its own blob and point the slides at it, rather than
	// inlining images as base64: library pages stay small and images get cached
	const stored = await storeMediaFromGit(
		fuizConfig.config,
		client,
		bucket,
		fuizId,
		commitSha || 'main',
		commitSha ?? null
	);
	const processedConfig = stored.config;

	// Generate thumbnail
	const thumbnailData = await getThumbnail(stored.firstImage);

	// Store processed config in R2 bucket
	const fullConfig: ReferencingOnlineFuiz = {
		config: processedConfig,
		author: fuizConfig.author,
		language: fuizConfig.language,
		subjects: fuizConfig.subjects,
		grades: fuizConfig.grades,
		keywords: fuizConfig.keywords
	};

	await bucket.put(fuizId, JSON.stringify(fullConfig));

	// Images this version no longer uses
	await deleteImagesExcept(fuizId, stored.keys, bucket);

	// Prepare subjects, grades, and keywords as JSON arrays
	const subjectsJson =
		fuizConfig.subjects && fuizConfig.subjects.length > 0
			? JSON.stringify(fuizConfig.subjects)
			: null;
	const gradesJson =
		fuizConfig.grades && fuizConfig.grades.length > 0 ? JSON.stringify(fuizConfig.grades) : null;
	const keywordsJson =
		fuizConfig.keywords && fuizConfig.keywords.length > 0
			? JSON.stringify(fuizConfig.keywords)
			: null;

	// Replace the old entry only now that everything above succeeded, so a failed
	// sync (e.g. GitLab rate limiting) leaves the previous version in the library
	await database.deleteFuiz(fuizId);
	await database.insertFuiz({
		id: fuizId,
		storage_id: fuizId,
		title: processedConfig.title,
		author: fuizConfig.author,
		language: fuizConfig.language,
		subjects: subjectsJson,
		grades: gradesJson,
		keywords: keywordsJson,
		slides_count: processedConfig.slides.length,
		thumbnail: thumbnailData?.thumbnail || null,
		thumbnail_alt: thumbnailData?.thumbnailAlt || null,
		git_commit_sha: commitSha || null,
		played_count: playedCount,
		view_count: viewCount,
		published_at: publishedAt?.toISOString() || new Date().toISOString(),
		updated_at: updatedAt?.toISOString() || new Date().toISOString()
	});
}

/**
 * Sync a single fuiz from Git repository to database
 */
export async function syncSingleFuiz(
	storageId: string,
	bucket?: BaseBlobStorage,
	database?: BaseDatabase,
	lastCommitSha?: string,
	firstCommitDate?: Date,
	lastCommitDate?: Date
): Promise<void> {
	if (!bucket || !database) {
		throw new Error('Bucket and database are required');
	}

	// Get Git client to read from repository
	const botToken = process.env.GIT_BOT_TOKEN;
	if (!botToken) {
		throw new Error('GIT_BOT_TOKEN is required for sync operations');
	}

	const provider = getDefaultProvider();
	const tokens: OAuthTokens = {
		access_token: botToken,
		token_type: 'Bearer'
	};

	const client = createGitClient(provider, tokens);

	// The storageId is the UUID from the branch name
	const fuizId = storageId;

	console.log(`Syncing fuiz ${fuizId} from Git`);

	// Get config.toml from Git repository
	const configPath = `${fuizId}/config.toml`;
	const configContentBytes = await client.getFileContent(configPath, lastCommitSha);

	// If config not found, delete the fuiz
	if (!configContentBytes) {
		await deleteFuiz(fuizId, bucket, database);
		return;
	}

	// Check if this is an update to an existing fuiz
	const existing = await database.getExistingStats(fuizId);

	let playedCount = 0;
	let viewCount = 0;
	let publishedAt: Date;

	if (existing) {
		// This is an update - preserve statistics and original published date
		playedCount = existing.played_count;
		viewCount = existing.view_count;
		publishedAt = new Date(existing.published_at);
	} else {
		// New fuiz - use firstCommitDate from GitLab event, or current date as fallback
		publishedAt = firstCommitDate || new Date();
	}

	// updated_at is the lastCommitDate from GitLab event, or current date as fallback
	const updatedAt = lastCommitDate || new Date();

	// Process and store the fuiz
	await processFuizConfig(
		fuizId,
		new TextDecoder().decode(configContentBytes),
		client,
		bucket,
		database,
		lastCommitSha,
		playedCount,
		viewCount,
		publishedAt,
		updatedAt
	);

	console.log(`Successfully synced fuiz ${fuizId}`);
}

/**
 * Sync all fuizzes from Git repository (manual full sync)
 */
export async function syncAll(
	bucket: BaseBlobStorage,
	database: BaseDatabase,
	botToken?: string,
	/** Re-process fuizzes even when their commit hasn't changed, e.g. after a storage format change */
	force = false
): Promise<void> {
	if (!botToken) {
		throw new Error('GIT_BOT_TOKEN is required for full sync');
	}

	const provider = getDefaultProvider();
	const tokens: OAuthTokens = {
		access_token: botToken,
		token_type: 'Bearer'
	};

	const client = createGitClient(provider, tokens);

	console.log('Fetching all fuizzes from Git repository...');

	// Get all top-level items
	const rootItems = await client.listDirectories('');

	for (const itemPath of rootItems) {
		const fuizId = itemPath;
		const configPath = `${fuizId}/config.toml`;

		try {
			// Check if config.toml exists
			const configContentBytes = await client.getFileContent(configPath);
			if (!configContentBytes) {
				// Not a fuiz directory, skip
				continue;
			}

			// Get commit info (SHA, first commit date, last commit date)
			const commitInfo = await client.getFileCommitInfo(configPath);

			// Check if already exists in fuizzes table with same commit
			const existing = await database.getExistingStats(fuizId);

			if (!force && existing && existing.git_commit_sha === commitInfo.sha) {
				console.log(`Fuiz ${fuizId} already up to date (${commitInfo.sha}), skipping`);
				continue;
			}

			let playedCount = 0;
			let viewCount = 0;
			let publishedAt: Date;

			if (existing) {
				console.log(`Updating fuiz ${fuizId} (${existing.git_commit_sha} -> ${commitInfo.sha})`);
				// Preserve statistics and original published date
				playedCount = existing.played_count;
				viewCount = existing.view_count;
				publishedAt = new Date(existing.published_at);
			} else {
				console.log(`Processing new fuiz: ${fuizId}`);
				// New fuiz - use first commit date as published date
				publishedAt = commitInfo.firstCommitDate;
			}

			// Process and store the fuiz
			await processFuizConfig(
				fuizId,
				new TextDecoder().decode(configContentBytes),
				client,
				bucket,
				database,
				commitInfo.sha,
				playedCount,
				viewCount,
				publishedAt,
				commitInfo.lastCommitDate
			);

			console.log(`Successfully synced fuiz: ${fuizId}`);
		} catch (err) {
			console.error(`Failed to sync fuiz ${fuizId}:`, err);
			// Continue with next fuiz
		}
	}

	console.log('Full sync complete');
}
