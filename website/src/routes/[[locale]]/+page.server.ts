import { getLocale } from '$lib/paraglide/runtime';
import { getReadyMade } from '$lib/server/library';
import { getPlayersJoined } from '$lib/server/playersJoined';
import type { PageServerLoad } from './$types';

export const load = (async ({ platform, fetch }) => {
	const [playersJoined, readyMade] = await Promise.all([
		getPlayersJoined(platform),
		getReadyMade(fetch, getLocale())
	]);
	return { playersJoined, readyMade };
}) satisfies PageServerLoad;
