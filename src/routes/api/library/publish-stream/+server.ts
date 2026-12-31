/**
 * Streaming publish endpoint
 * Sends progress updates as Server-Sent Events
 */

import { json } from '@sveltejs/kit';
import { v5 as uuidv5 } from 'uuid';

import { env } from '$env/dynamic/private';
import { stringifyToml, urlifyBase64, urlifyImage } from '$lib';
import type { BaseAI } from '$lib/ai/base';
import { createGitClient } from '$lib/git/factory';
import { COMMUNITY_DIRECTORY } from '$lib/libraryPaths';
import { PUBLISHED_LICENSE } from '$lib/licenses';
import {
	type FullOnlineFuiz,
	getTitle,
	type IdlessFullFuizConfig,
	type ReferencingOnlineFuiz
} from '$lib/types';

import { getAuthenticatedProvider, getTokens } from '../../git/gitUtil';
import type { RequestHandler } from './$types';
import { openMergeRequest, unlessDone } from './again';
import type { PublishingState } from './types';

async function extractKeywords(ai: BaseAI, config: IdlessFullFuizConfig): Promise<string[]> {
	const input = config.slides.map(getTitle).join('\n');

	const content = await ai.generateKeywords(
		'Give sixteen keywords of the following user content to aid users find it while searching, as a JSON array no other system text ever',
		input
	);

	if (!content) {
		console.error('Invalid keywords AI response');
		return [];
	}

	try {
		const parsed: unknown = JSON.parse(content);
		if (
			!Array.isArray(parsed) ||
			!parsed.every((item): item is string => typeof item === 'string')
		) {
			console.error('Expected JSON array of strings from AI, got:', content);
			return [];
		}
		return parsed;
	} catch {
		console.error('Failed to parse keywords AI response:', content);
		return [];
	}
}

export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	if (!locals.publishJobsStore) {
		return json({ error: 'publish_not_configured' }, { status: 503 });
	}

	// Check Git authentication
	const provider = getAuthenticatedProvider(cookies);
	if (!provider) {
		return json({ error: 'git_auth_required' }, { status: 401 });
	}

	const tokens = getTokens(cookies, provider);
	if (!tokens) {
		return json({ error: 'git_auth_required' }, { status: 401 });
	}

	// Get job ID from query params
	const jobId = url.searchParams.get('job');
	if (!jobId) {
		return json({ error: 'missing_job_id' }, { status: 400 });
	}

	// Retrieve job data from KV
	const fuizConfig = await locals.publishJobsStore.get<FullOnlineFuiz>(jobId, 'json');
	if (!fuizConfig) {
		return json({ error: 'job_not_found' }, { status: 404 });
	}

	// Clean up job data
	await locals.publishJobsStore.delete(jobId);

	/** Whether anyone is still there to hear how it goes */
	let listening = true;

	// Create a readable stream for SSE
	const stream = new ReadableStream({
		async start(controller) {
			const encoder = new TextEncoder();

			function send(event: 'progress', data: { state: PublishingState; message: string }): void;
			function send(event: 'complete', data: { pr_url: string }): void;
			function send(event: 'error', data: { message: string }): void;
			function send(event: string, data: Record<string, unknown>): void {
				// a closed tab doesn't stop the publishing halfway
				if (!listening) return;
				controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
			}

			try {
				// Generate keywords using AI
				send('progress', { state: 'generating-keywords', message: 'Generating keywords...' });
				const keywords = locals.ai ? await extractKeywords(locals.ai, fuizConfig.config) : [];

				// Fork repository
				send('progress', { state: 'forking', message: 'Forking repository...' });
				const client = createGitClient(provider, tokens);
				const { forkId, upstreamId } = await client.forkRepository();

				// Extract images and convert them to local references
				const [urlifiedConfig, images] = urlifyBase64(fuizConfig.config);

				// A chosen cover is stored next to the slide images
				const cover = fuizConfig.cover?.Image.Base64;
				const coverImage = cover ? urlifyImage(cover) : undefined;
				if (coverImage) images.push(coverImage);

				const withoutKeywords: ReferencingOnlineFuiz = {
					author: fuizConfig.author,
					language: fuizConfig.language,
					subjects: fuizConfig.subjects,
					grades: fuizConfig.grades,
					...(cover && coverImage ? { cover: { url: coverImage.name, alt: cover.alt } } : {}),
					...(fuizConfig.cover === null ? { cover: false } : {}),
					config: urlifiedConfig
				};

				// Convert to TOML
				const tomlContent = stringifyToml({
					...withoutKeywords,
					license: PUBLISHED_LICENSE,
					keywords
				});

				// The keywords come out different every time, and trying again after a problem has to
				// go on with the same submission rather than start another
				const fuizId = uuidv5(stringifyToml(withoutKeywords), uuidv5.DNS);

				// Create branch
				send('progress', { state: 'creating-branch', message: 'Creating branch...' });
				const branchName = `submission/${fuizId}`;
				const defaultBranch = env.GIT_DEFAULT_BRANCH || 'main';

				await unlessDone(() => client.createBranch(forkId, branchName, defaultBranch));

				// Upload files
				send('progress', { state: 'uploading', message: 'Uploading files...' });

				const fileNameToPath = (fileName: string) => `${COMMUNITY_DIRECTORY}/${fuizId}/${fileName}`;

				const uniqueImageFiles = new Map<string, string>();
				for (const image of images) {
					if (!uniqueImageFiles.has(image.name)) {
						uniqueImageFiles.set(image.name, image.base64);
					}
				}

				const filesToUpload = [
					{
						path: fileNameToPath('config.toml'),
						content: tomlContent,
						encoding: 'text' as const
					},
					...uniqueImageFiles.entries().map(([name, base64]) => ({
						path: fileNameToPath(name),
						content: base64,
						encoding: 'base64' as const
					}))
				];

				// One commit, so either all of them are there or none
				await unlessDone(() =>
					client.createMultipleFiles(
						forkId,
						filesToUpload,
						branchName,
						`Add fuiz: ${fuizConfig.config.title} (${filesToUpload.length} files)`
					)
				);

				// Create PR
				send('progress', { state: 'creating-pr', message: 'Creating pull request...' });

				const prBody = `## Fuiz Submission

**Title:** ${fuizConfig.config.title}

**Author:** ${fuizConfig.author}

**Language:** ${fuizConfig.language}

**Subjects:** ${fuizConfig.subjects?.join(', ') || 'None'}

**Grades:** ${fuizConfig.grades?.join(', ') || 'None'}

**License:** ${PUBLISHED_LICENSE}, agreed to when submitting

### Details
- **Slides:** ${fuizConfig.config.slides.length}
- **Fuiz ID:** ${fuizId}
- **Images:** ${uniqueImageFiles.size} file(s)
- **Cover:** ${coverImage ? coverImage.name : fuizConfig.cover === null ? 'none' : 'first slide image'}

---
*This PR was automatically created by the Fuiz publishing system.*
*Merge this PR to publish the fuiz to the public library.*`;

				const prUrl = await client
					.createPullRequest({
						sourceBranch: branchName,
						targetBranch: defaultBranch,
						sourceProjectId: forkId,
						targetProjectId: upstreamId,
						title: `[Submission] ${fuizConfig.config.title}`,
						description: prBody
					})
					.then((pr) => pr.url)
					.catch((error) => {
						const open = openMergeRequest(error);
						if (open === undefined) throw error;
						return `https://gitlab.com/${env.GIT_REPO_OWNER}/${env.GIT_REPO_NAME}/-/merge_requests/${open}`;
					});

				// Send success
				send('complete', { pr_url: prUrl });
			} catch (err) {
				console.error('Failed to publish:', err);
				send('error', { message: String(err) });
			} finally {
				if (listening) controller.close();
			}
		},
		cancel() {
			listening = false;
		}
	});

	return new Response(stream, {
		headers: {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache',
			Connection: 'keep-alive'
		}
	});
};
