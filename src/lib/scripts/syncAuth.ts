/**
 * Shared checks for the library sync endpoints
 */

import { timingSafeEqual } from 'node:crypto';
import { error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';

/**
 * Timing-safe string comparison to prevent timing attacks
 */
export function timingSafeEqualString(a: string, b: string): boolean {
	const aEncoded = new TextEncoder().encode(a);
	const bEncoded = new TextEncoder().encode(b);
	if (aEncoded.byteLength !== bEncoded.byteLength) return false;
	return timingSafeEqual(aEncoded, bEncoded);
}

/** Rejects requests without `Authorization: Bearer $GIT_WEBHOOK_SECRET` */
export function requireSyncSecret(request: Request): void {
	const authHeader = request.headers.get('Authorization');

	if (!authHeader || !env.GIT_WEBHOOK_SECRET) {
		console.error('Missing authorization or webhook secret configuration');
		error(401, 'Unauthorized');
	}

	if (!timingSafeEqualString(authHeader, `Bearer ${env.GIT_WEBHOOK_SECRET}`)) {
		console.error('Invalid webhook secret');
		error(401, 'Unauthorized');
	}
}

/**
 * Keeps work going after the response is sent: through `waitUntil` on
 * Cloudflare (which allows about 30 seconds more), and as a plain promise on a
 * long-running server.
 */
export function inBackground(platform: App.Platform | undefined, work: Promise<unknown>): void {
	const guarded = work.catch((err) => console.error('Background work failed:', err));
	platform?.ctx?.waitUntil(guarded);
}
