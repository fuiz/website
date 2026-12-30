import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { timingSafeEqualString } from '$lib/scripts/syncAuth';
import { canSearchPictures, expiry, keepToken } from '$lib/server/openverse';
import type { RequestHandler } from './$types';

/**
 * Takes a token for Openverse, just as Openverse gave it, from the scheduled job in .gitlab-ci.yml.
 * The job proves itself with the secret that both have: `Authorization: Bearer $OPENVERSE_CLIENT_SECRET`
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!canSearchPictures()) error(404);
	const given = request.headers.get('authorization') ?? '';
	if (!timingSafeEqualString(given, `Bearer ${env.OPENVERSE_CLIENT_SECRET}`)) error(401);
	const { access_token, expires_in } = await request.json().catch(() => ({}));
	if (typeof access_token !== 'string' || !access_token || !(expires_in > 60)) error(400);
	await keepToken({ value: access_token, until: expiry(expires_in) }, locals.shareStore);
	return json({ success: true });
};
