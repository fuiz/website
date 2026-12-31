/**
 * Base database abstract class
 * Provides a high-level interface for fuiz library database operations
 */

import type { PublishedFuizDB } from '$lib/types';

type Grade = typeof import('$lib/types').grades[number];
type Subject = typeof import('$lib/types').subjects[number];

export type FuizInsertData = {
	id: string;
	storage_id: string;
	/** Directory in Git */
	path: string;
	title: string;
	author: string;
	language: string;
	subjects: string | null;
	grades: string | null;
	keywords: string | null;
	slides_count: number;
	thumbnail_file: string | null;
	thumbnail_alt: string | null;
	license: string | null;
	generated: boolean;
	git_commit_sha: string | null;
	git_tree_sha: string | null;
	played_count: number;
	view_count: number;
	published_at: string;
	updated_at: string;
};

export type FuizExistingStats = {
	id: string;
	/** Directory in Git; null for fuizzes synced before directories were recorded */
	path: string | null;
	played_count: number;
	view_count: number;
	published_at: string;
	/** Date of the commit it was synced at */
	updated_at: string;
	git_commit_sha: string | null;
	git_tree_sha: string | null;
};

/** What a full sync compares against the repository */
export type FuizSyncState = { id: string; path: string | null; git_tree_sha: string | null };

export type SearchFilters = {
	languages?: string[];
	subjects?: Subject[];
	grades?: Grade[];
	/** Only fuizzes people made, not generated ones */
	community?: boolean;
	/** The subject whose name was searched for: its fuizzes are found as well */
	named?: Subject;
};

export type SearchPage = {
	results: PublishedFuizDB[];
	/** Number of matches over all pages */
	total: number;
	/** Nothing matched what was typed; these come close to it */
	close: boolean;
};

/** A fuiz waiting to be synced from Git */
export type QueuedSync = {
	/** The fuiz directory in Git */
	path: string;
	/** Commit to sync from, or null to look up the latest one */
	commit_sha: string | null;
	commit_date: string | null;
	/** Tree id of the directory when known; a fuiz that already has it is skipped */
	tree_sha: string | null;
	/** Re-process even when the commit is unchanged */
	force: boolean;
	attempts: number;
	/** When it was queued, to tell whether it was queued again while syncing */
	queued_at: string;
};

export type SyncQueueStatus = {
	pending: number;
	/** Entries that failed too often to be retried, with their last error */
	failed: { path: string; attempts: number; last_error: string | null }[];
};

/** Entries are given up after this many failed attempts, until queued again */
export const MAX_SYNC_ATTEMPTS = 5;

export abstract class BaseDatabase {
	abstract tableExists(): Promise<boolean>;
	abstract getById(id: string): Promise<PublishedFuizDB | null>;
	/** How many fuizzes each subject has under the filters, most first */
	abstract subjectCounts(filters: SearchFilters): Promise<{ subject: string; count: number }[]>;

	/** Matches for a search term and filters, best first; newest first when there is no term */
	abstract search(
		term: string,
		filters: SearchFilters,
		limit: number,
		offset?: number
	): Promise<SearchPage>;
	abstract getDistinctLanguages(): Promise<string[]>;
	abstract getExistingStats(id: string): Promise<FuizExistingStats | null>;
	/** Inserts the fuiz, or replaces every field of the existing row in one statement */
	abstract upsertFuiz(data: FuizInsertData): Promise<void>;
	abstract deleteFuiz(id: string): Promise<void>;

	/** Adds fuizzes to the sync queue, replacing any pending entry for the same fuiz */
	abstract enqueueSync(items: Omit<QueuedSync, 'attempts' | 'queued_at'>[]): Promise<void>;
	/** The next entries to sync, fewest attempts and oldest first */
	abstract nextQueuedSyncs(limit: number): Promise<QueuedSync[]>;
	/** Removes an entry once synced, unless it was queued again in the meantime */
	abstract finishQueuedSync(item: QueuedSync): Promise<void>;
	abstract failQueuedSync(path: string, error: string): Promise<void>;

	/** Directory and tree id of the given fuizzes that are in the library */
	abstract getSyncStates(ids: string[]): Promise<FuizSyncState[]>;

	/** Records that a fuiz moved to another directory, unchanged */
	abstract updatePath(id: string, path: string): Promise<void>;

	/** Records that a full sync found these fuizzes in Git */
	abstract markSeen(ids: string[], syncId: string): Promise<void>;

	/** Fuizzes in the library that a full sync didn't find */
	abstract unseenFuizzes(syncId: string): Promise<{ id: string; path: string | null }[]>;

	/** Registers listing pages of a full sync, ignoring ones already registered */
	abstract addSyncPages(syncId: string, pages: string[]): Promise<void>;

	/** Marks a listing page done; returns how many pages of that sync are left undone */
	abstract finishSyncPage(syncId: string, page: string): Promise<number>;

	/** Forgets the listing pages of a finished full sync, and of any started over a day ago */
	abstract clearSyncPages(syncId: string): Promise<void>;

	/** Whether the fuiz with this id is queued from a directory other than `path` */
	abstract isQueuedElsewhere(id: string, path: string): Promise<boolean>;
	abstract syncQueueStatus(): Promise<SyncQueueStatus>;
}
