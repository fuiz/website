import { error, json } from '@sveltejs/kit';
import { readFuiz } from '$lib/fuizFile';
import { MAX_SHARED_BYTES } from '$lib/limits';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = async ({ request, locals }) => {
	if (!locals.shareStore) {
		error(503, 'Share functionality is not configured');
	}

	const body = await request.arrayBuffer();
	if (body.byteLength > MAX_SHARED_BYTES) {
		error(413, 'fuiz is too big to share');
	}

	let config: string;
	try {
		config = JSON.stringify(readFuiz(JSON.parse(new TextDecoder().decode(body))));
	} catch {
		error(400, 'not a fuiz');
	}

	const id = crypto.randomUUID();

	await locals.shareStore.put(id, config, {
		expirationTtl: 60 * 60 * 24 * 30
	});

	return json(id);
};
