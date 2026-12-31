/**
 * GitLab API client implementation
 * Uses GitLab REST API v4
 * API docs: https://docs.gitlab.com/ee/api/
 */

import { BaseGitClient, RateLimitError, type TreeEntry } from './base';
import type { BranchInfo, GitUser, OAuthTokens, PROptions, PRResponse } from './types';

/**
 * GitLab rate limits bursts of requests (a full library sync reads every quiz and
 * image), answering 429. Waits as long as it asks and tries again, unless that is longer
 * than `maxWait` seconds: then throws a RateLimitError, for the caller to retry later.
 */
async function fetchWithRetry(
	url: string,
	init: RequestInit,
	maxWait: number,
	attempts = 5
): Promise<Response> {
	for (let attempt = 1; ; attempt++) {
		const response = await fetch(url, init);
		if (response.status !== 429) return response;
		const retryAfter = Number(response.headers.get('retry-after'));
		const delaySeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2 ** attempt;
		const limit = response.headers.get('ratelimit-name') ?? 'unnamed limit';
		if (delaySeconds > maxWait || attempt >= attempts) {
			throw new RateLimitError(delaySeconds, limit);
		}
		console.warn(`GitLab 429 (${limit}), retrying in ${delaySeconds}s: ${new URL(url).pathname}`);
		await new Promise((resolve) => setTimeout(resolve, delaySeconds * 1000));
	}
}

export class GitLabClient extends BaseGitClient {
	private apiBase = 'https://gitlab.com/api/v4';
	private projectPath: string;

	constructor(tokens: OAuthTokens, repoOwner: string, repoName: string) {
		super(tokens, repoOwner, repoName);
		this.projectPath = encodeURIComponent(`${repoOwner}/${repoName}`);
	}

	private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
		const url = `${this.apiBase}${endpoint}`;
		// A 429 means GitLab didn't process the request, so retrying is safe for writes too
		const response = await fetchWithRetry(
			url,
			{
				...options,
				headers: {
					Authorization: `Bearer ${this.tokens.access_token}`,
					'Content-Type': 'application/json',
					...options.headers
				}
			},
			this.maxRateLimitWait
		);

		if (!response.ok) {
			const error = await response.text();
			throw new Error(`GitLab API error: ${response.status} ${response.statusText} - ${error}`, {
				cause: { status: response.status, statusText: response.statusText, response: error }
			});
		}

		return response.json() as Promise<T>;
	}

	async getCurrentUser(): Promise<GitUser> {
		const user = await this.request<{
			id: number;
			username: string;
			name: string;
			email?: string;
			avatar_url?: string;
		}>('/user');

		return {
			id: user.id,
			username: user.username,
			name: user.name,
			email: user.email,
			avatar_url: user.avatar_url
		};
	}

	async createBranch(projectId: number, name: string, from: string = 'main'): Promise<BranchInfo> {
		const response = await this.request<{
			name: string;
			commit: {
				id: string;
				message: string;
			};
		}>(`/projects/${projectId}/repository/branches`, {
			method: 'POST',
			body: JSON.stringify({
				branch: name,
				ref: from
			})
		});

		return {
			name: response.name,
			commit: {
				sha: response.commit.id,
				message: response.commit.message
			}
		};
	}

	async createPullRequest(options: PROptions): Promise<PRResponse> {
		const body = {
			source_branch: options.sourceBranch,
			target_branch: options.targetBranch,
			target_project_id: options.targetProjectId,
			title: options.title,
			description: options.description
		};

		console.log('[GitLab] Creating merge request from:', options.sourceProjectId);
		const response = await this.request<{
			id: number;
			iid: number;
			web_url: string;
			state: string;
			source_branch: string;
			target_branch: string;
			title: string;
			merged_at?: string;
			merge_commit_sha?: string;
		}>(`/projects/${options.sourceProjectId}/merge_requests`, {
			method: 'POST',
			body: JSON.stringify(body)
		});

		console.log('[GitLab] Merge request created:', response.web_url);

		return {
			id: response.id,
			iid: response.iid,
			url: response.web_url,
			state: response.state as 'opened' | 'merged' | 'closed',
			source_branch: response.source_branch,
			target_branch: response.target_branch,
			title: response.title,
			merged_at: response.merged_at,
			merge_commit_sha: response.merge_commit_sha
		};
	}

	async getOwnOpenPullRequests(): Promise<{ title: string; url: string }[]> {
		const requests = await this.request<{ title: string; web_url: string }[]>(
			`/projects/${this.projectPath}/merge_requests?state=opened&scope=created_by_me&per_page=100`
		);
		return requests.map(({ title, web_url }) => ({ title, url: web_url }));
	}

	async getFileContent(
		path: string,
		ref: string = 'main'
	): Promise<Uint8Array<ArrayBuffer> | null> {
		const encodedPath = encodeURIComponent(path);
		const response = await fetchWithRetry(
			`${this.apiBase}/projects/${this.projectPath}/repository/files/${encodedPath}/raw?ref=${ref}`,
			{
				headers: {
					Authorization: `Bearer ${this.tokens.access_token}`
				}
			},
			this.maxRateLimitWait
		);

		if (!response.ok) {
			// Return null on 404, throw on other errors
			if (response.status === 404) {
				return null;
			}
			throw new Error(`Failed to get file content: ${response.status} ${response.statusText}`);
		}

		return await response.bytes();
	}

	async getTextFiles(paths: string[], ref: string = 'main'): Promise<Map<string, string>> {
		const response = await fetchWithRetry(
			'https://gitlab.com/api/graphql',
			{
				method: 'POST',
				headers: {
					Authorization: `Bearer ${this.tokens.access_token}`,
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					query: `query ($project: ID!, $ref: String!, $paths: [String!]!) {
						project(fullPath: $project) {
							repository { blobs(ref: $ref, paths: $paths) { nodes { path rawSize rawTextBlob } } }
						}
					}`,
					variables: { project: `${this.repoOwner}/${this.repoName}`, ref, paths }
				})
			},
			this.maxRateLimitWait
		);
		if (!response.ok) {
			throw new Error(`Failed to get files: ${response.status} ${response.statusText}`);
		}
		const { data, errors } = (await response.json()) as {
			data?: {
				project: {
					repository: {
						blobs: {
							nodes: { path: string; rawSize: string | number; rawTextBlob: string | null }[];
						};
					};
				} | null;
			};
			errors?: { message: string }[];
		};
		if (!data?.project) {
			throw new Error(`Failed to get files: ${errors?.[0]?.message ?? 'project not found'}`);
		}
		const size = (content: string) => new TextEncoder().encode(content).length;
		const files = new Map<string, string>();
		for (const { path, rawSize, rawTextBlob } of data.project.repository.blobs.nodes) {
			// a size that differs means the text was cut short or isn't valid UTF-8
			if (rawTextBlob !== null && size(rawTextBlob) === Number(rawSize)) {
				files.set(path, rawTextBlob);
			}
		}
		return files;
	}

	async getFileCommitInfo(
		path: string,
		ref: string = 'main'
	): Promise<{ sha: string; firstCommitDate: Date; lastCommitDate: Date }> {
		// Newest first; read every page so the oldest commit really is the first one
		const perPage = 100;
		const commits: Array<{ id: string; committed_date: string }> = [];
		for (let page = 1; ; page++) {
			const response = await this.request<Array<{ id: string; committed_date: string }>>(
				`/projects/${this.projectPath}/repository/commits?path=${encodeURIComponent(path)}&ref_name=${ref}&per_page=${perPage}&page=${page}`
			);
			commits.push(...response);
			if (response.length < perPage) break;
		}

		if (commits.length === 0) {
			throw new Error(`No commits found for file: ${path}`);
		}

		// First commit in response is the most recent (last commit)
		const lastCommit = commits[0];
		// Last commit in response is the oldest (first commit)
		const firstCommit = commits[commits.length - 1];

		return {
			sha: lastCommit.id,
			firstCommitDate: new Date(firstCommit.committed_date),
			lastCommitDate: new Date(lastCommit.committed_date)
		};
	}

	async changedPaths(from: string, to: string): Promise<string[]> {
		const response = await this.request<{
			diffs: Array<{ old_path: string; new_path: string }>;
		}>(
			`/projects/${this.projectPath}/repository/compare?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&straight=true`
		);
		return [...new Set(response.diffs.flatMap((d) => [d.old_path, d.new_path]))];
	}

	async listDirectoryPage(
		path: string,
		page: number,
		ref: string = 'main'
	): Promise<{ directories: TreeEntry[]; more: boolean }> {
		// The tree API returns 20 entries per page by default; 100 is its maximum
		const perPage = 100;
		const response = await this.request<Array<{ id: string; path: string; type: string }>>(
			`/projects/${this.projectPath}/repository/tree?path=${encodeURIComponent(path)}&ref=${encodeURIComponent(ref)}&per_page=${perPage}&page=${page}`
		);
		return {
			directories: response
				.filter((item) => item.type === 'tree')
				.map((item) => ({ path: item.path, sha: item.id })),
			more: response.length === perPage
		};
	}

	async getBranchHead(branch: string = 'main'): Promise<{ sha: string; date: Date }> {
		const commit = await this.request<{ id: string; committed_date: string }>(
			`/projects/${this.projectPath}/repository/commits/${encodeURIComponent(branch)}`
		);
		return { sha: commit.id, date: new Date(commit.committed_date) };
	}

	/**
	 * Create multiple files in a single commit using GitLab Commits API
	 * More efficient than creating files one by one
	 */
	async createMultipleFiles(
		projectId: number,
		files: Array<{ path: string; content: string; encoding?: 'text' | 'base64' }>,
		branch: string,
		message: string
	): Promise<void> {
		const actions = files.map((file) => ({
			action: 'create',
			file_path: file.path,
			content: file.content,
			encoding: file.encoding || 'text'
		}));

		await this.request(`/projects/${projectId}/repository/commits`, {
			method: 'POST',
			body: JSON.stringify({
				branch,
				commit_message: message,
				actions
			})
		});
	}

	/**
	 * Fork the repository to the authenticated user's account
	 * Returns the forked project identifier
	 */
	async forkRepository(): Promise<{
		forkId: number;
		upstreamId: number;
	}> {
		const upstreamProject = await this.request<{
			id: number;
		}>(`/projects/${this.projectPath}`);

		const upstreamId = upstreamProject.id;

		// Check if fork already exists with Owner access
		// List all forks where user has Owner access (min_access_level=50)
		// https://docs.gitlab.com/api/project_forks/
		console.log('[GitLab] Checking for existing forks with owner access...');
		const forks = await this.request<
			Array<{
				id: number;
				import_status?: string;
			}>
		>(`/projects/${upstreamId}/forks?min_access_level=50`);

		// If any fork with owner access exists, use the first one
		if (forks.length > 0) {
			const fork = forks[0];
			console.log('[GitLab] Using existing fork with owner access:', fork.id);

			// Ensure fork is ready
			if (
				fork.import_status &&
				fork.import_status !== 'finished' &&
				fork.import_status !== 'none'
			) {
				console.log('[GitLab] Waiting for fork to complete...');
				await this.waitForFork(fork.id);
			}

			return {
				forkId: fork.id,
				upstreamId
			};
		}

		// No fork with owner access exists, try to create one
		console.log('[GitLab] No fork with owner access found, creating new fork...');
		const response = await this.request<{
			id: number;
		}>(`/projects/${upstreamId}/fork`, {
			method: 'POST',
			body: JSON.stringify({})
		});

		const forkId = response.id;

		// Wait for fork to complete (GitLab forks asynchronously)
		console.log('[GitLab] Waiting for fork to complete...');
		await this.waitForFork(forkId);
		console.log('[GitLab] Fork ready:', forkId);

		return {
			forkId,
			upstreamId
		};
	}

	/**
	 * Wait for fork to complete (GitLab forks are created asynchronously)
	 */
	private async waitForFork(forkId: number, maxAttempts: number = 30): Promise<void> {
		for (let i = 0; i < maxAttempts; i++) {
			try {
				const project = await this.request<{ import_status: string }>(`/projects/${forkId}`);

				if (project.import_status === 'finished' || project.import_status === 'none') {
					return;
				}

				// Wait 2 seconds before checking again
				await new Promise((resolve) => setTimeout(resolve, 2000));
			} catch {
				// Project might not be ready yet, wait and retry
				await new Promise((resolve) => setTimeout(resolve, 2000));
			}
		}

		throw new Error('Fork creation timed out');
	}
}
