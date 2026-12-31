import { getReadyMade } from '$lib/landing/readyMade.server';
import { getPlayersJoined } from '$lib/server/playersJoined';
import type { PageServerLoad } from './$types';

export const load = (async ({ platform, locals }) => {
	const [playersJoined, readyMade] = await Promise.all([
		getPlayersJoined(platform),
		getReadyMade(locals)
	]);
	return { playersJoined, readyMade };
}) satisfies PageServerLoad;
