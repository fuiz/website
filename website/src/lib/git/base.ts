/**
 * Base Git client abstract class
 * Provides a common interface for different Git providers (GitLab, GitHub, etc.)
 */

import type { BranchInfo, GitUser, OAuthTokens, PROptions, PRResponse } from './types';

/**
 * The Git provider asked for a longer pause than the client waits for itself.
 * Work that can be retried later (a sync task in a queue) should be, after `retryAfterSeconds`.
 */
export class RateLimitError extends Error {
	constructor(
		readonly retryAfterSeconds: number,
		limit: string
	) {
		super(`Rate limited (${limit}), retry after ${retryAfterSeconds}s`);
		this.name = 'RateLimitError';
	}
}

/** A directory in the repository, with the hash of its contents (its Git tree id) */
export type TreeEntry = { path: string; sha: string };

/** Most files to ask getTextFiles for at once: GitLab's query cost limit allows about 50 */
export const MAX_TEXT_FILES = 25;

export abstract class BaseGitClient {
	protected tokens: OAuthTokens;
	protected repoOwner: string;
	protected repoName: string;
	/**
	 * Longest pause asked for by a rate limit that a request waits out before retrying.
	 * A longer one throws a RateLimitError.
	 */
	maxRateLimitWait = 60;

	constructor(tokens: OAuthTokens, repoOwner: string, repoName: string) {
		this.tokens = tokens;
		this.repoOwner = repoOwner;
		this.repoName = repoName;
	}

	/**
	 * Get authenticated user information
	 */
	abstract getCurrentUser(): Promise<GitUser>;

	/**
	 * Create a new branch
	 * @param projectId Project identifier
	 * @param name Branch name
	 * @param from Source branch or commit (defaults to default branch)
	 */
	abstract createBranch(projectId: number, name: string, from?: string): Promise<BranchInfo>;

	/**
	 * Create a pull/merge request
	 * @param options PR options
	 */
	abstract createPullRequest(options: PROptions): Promise<PRResponse>;

	/** The open pull/merge requests to the repository from whoever is signed in, newest first */
	abstract getOwnOpenPullRequests(): Promise<{ title: string; url: string }[]>;

	/**
	 * Get file content from repository
	 * @param path File path relative to repo root
	 * @param ref Branch, tag, or commit SHA (defaults to default branch)
	 * @returns File content or null if file not found (404)
	 */
	abstract getFileContent(path: string, ref?: string): Promise<Uint8Array<ArrayBuffer> | null>;

	/**
	 * Get several text files in one request
	 * @param paths File paths relative to repo root, at most MAX_TEXT_FILES
	 * @param ref Branch, tag, or commit SHA (defaults to default branch)
	 * @returns The contents by path. A file that is missing, or that couldn't be read whole
	 * this way, is left out: getFileContent tells which.
	 */
	abstract getTextFiles(paths: string[], ref?: string): Promise<Map<string, string>>;

	/**
	 * Get commit information for a file (SHA, first commit date, last commit date)
	 * @param path File path relative to repo root
	 * @param ref Branch, tag, or commit SHA (defaults to default branch)
	 * @returns Object with commit SHA, first commit date (published_at), and last commit date (updated_at)
	 */
	abstract getFileCommitInfo(
		path: string,
		ref?: string
	): Promise<{ sha: string; firstCommitDate: Date; lastCommitDate: Date }>;

	/**
	 * Paths changed between two commits, as in `git diff --name-only from to`
	 * (both the old and new path of a renamed file)
	 */
	abstract changedPaths(from: string, to: string): Promise<string[]>;

	/**
	 * One page of the subdirectories of a directory, with their tree ids
	 * @param path Directory path relative to repo root ('' for the root)
	 * @param page Page number, from 1
	 * @param ref Branch, tag, or commit SHA (defaults to default branch)
	 */
	abstract listDirectoryPage(
		path: string,
		page: number,
		ref?: string
	): Promise<{ directories: TreeEntry[]; more: boolean }>;

	/** Every subdirectory of a directory, with their tree ids */
	async listDirectories(path: string, ref?: string): Promise<TreeEntry[]> {
		const all: TreeEntry[] = [];
		for (let page = 1; ; page++) {
			const { directories, more } = await this.listDirectoryPage(path, page, ref);
			all.push(...directories);
			if (!more) return all;
		}
	}

	/** The latest commit of a branch */
	abstract getBranchHead(branch?: string): Promise<{ sha: string; date: Date }>;

	/**
	 * Create multiple files in a single commit
	 * More efficient than creating files one by one
	 * @param projectId Project identifier
	 * @param files Array of files to create
	 * @param branch Branch name
	 * @param message Commit message
	 */
	abstract createMultipleFiles(
		projectId: number,
		files: Array<{ path: string; content: string; encoding?: 'text' | 'base64' }>,
		branch: string,
		message: string
	): Promise<void>;

	/**
	 * Fork the repository to the authenticated user's account
	 * Returns the forked project identifier
	 */
	abstract forkRepository(): Promise<{
		forkId: number;
		upstreamId: number;
	}>;
}
