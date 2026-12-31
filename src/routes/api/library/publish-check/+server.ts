/** Whether a quiz is in the library already, or waits to be let in, before the form is filled in */

import { json } from '@sveltejs/kit';
import { createGitClient } from '$lib/git/factory';
import { type FoundInLibrary, findInLibrary, waitingFor } from '$lib/server/alreadyPublished';
import { getAuthenticatedProvider, getTokens } from '../../git/gitUtil';
import type { RequestHandler } from './$types';

export type PublishCheck = {
	inLibrary?: FoundInLibrary;
	/** The merge request that is still open for it */
	waiting?: string;
};

const MAX_BYTES = 1024 * 1024;

/** Either one failing is no reason not to publish */
const orNothing = <T>(promise: Promise<T>) =>
	promise.catch((error) => {
		console.error('Failed to check a quiz to publish:', error);
		return undefined;
	});

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	const provider = getAuthenticatedProvider(cookies);
	const tokens = provider && getTokens(cookies, provider);
	if (!provider || !tokens) return json({ error: 'git_auth_required' }, { status: 401 });

	const body = await request.text();
	if (body.length > MAX_BYTES) return json({ error: 'too_big' }, { status: 413 });
	let quiz: { title?: unknown; questions?: unknown; source?: unknown } | null;
	try {
		quiz = JSON.parse(body);
	} catch {
		quiz = null;
	}
	const { title, questions, source } = quiz ?? {};
	if (
		typeof title !== 'string' ||
		!Array.isArray(questions) ||
		!questions.every((question) => typeof question === 'string')
	) {
		return json({ error: 'invalid_quiz' }, { status: 400 });
	}

	const [inLibrary, open] = await Promise.all([
		orNothing(
			findInLibrary(
				{ title, questions, source: typeof source === 'string' ? source : undefined },
				locals
			)
		),
		orNothing((async () => createGitClient(provider, tokens).getOwnOpenPullRequests())())
	]);

	return json({
		inLibrary,
		waiting: waitingFor(title, open ?? [])?.url
	} satisfies PublishCheck);
};
