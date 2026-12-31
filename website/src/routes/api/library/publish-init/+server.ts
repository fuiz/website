/**
 * Initialize publish job
 * Creates a job ID and stores FullOnlineFuiz for streaming endpoint
 */

import { json } from '@sveltejs/kit';
import { limits, MAX_SHARED_BYTES } from '$lib/limits';
import type { FullOnlineFuiz } from '$lib/types';
import { getAuthenticatedProvider, getTokens } from '../../git/gitUtil';
import type { RequestHandler } from './$types';

/** A cover sent by the publish form: an image as a data URL, with alt text, or null for none */
function isCover(value: unknown): boolean {
	if (value === null) return true;
	const image = (value as { Image?: { Base64?: { data?: unknown; alt?: unknown } } } | null)?.Image
		?.Base64;
	return (
		typeof image?.data === 'string' &&
		image.data.startsWith('data:image/') &&
		typeof image.alt === 'string' &&
		image.alt.length <= limits.fuiz.maxImageAltLength
	);
}

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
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

	try {
		const { fuiz }: { fuiz: FullOnlineFuiz } = await request.json();

		if (!fuiz || !fuiz.config || !fuiz.author || !fuiz.language) {
			return json({ error: 'missing_or_invalid_fuiz' }, { status: 400 });
		}

		if (fuiz.cover !== undefined && !isCover(fuiz.cover)) {
			return json({ error: 'invalid_cover' }, { status: 400 });
		}

		const job = JSON.stringify(fuiz);
		if (new TextEncoder().encode(job).length > MAX_SHARED_BYTES) {
			return json({ error: 'too_big' }, { status: 413 });
		}

		// Generate job ID
		const jobId = crypto.randomUUID();

		// Store job data in KV with 10 minute expiration
		await locals.publishJobsStore.put(jobId, job, { expirationTtl: 600 });

		return json({ jobId });
	} catch (err) {
		console.error('Failed to initialize publish:', err);
		return json({ error: 'init_failed', message: String(err) }, { status: 500 });
	}
};
