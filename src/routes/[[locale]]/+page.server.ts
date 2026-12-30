import { getReadyMade } from '$lib/landing/readyMade.server';
import type { PageServerLoad } from './$types';

async function getPlayersJoined(platform: Readonly<App.Platform> | undefined) {
	try {
		return (await platform?.env?.COUNTER?.getAllCounts())?.player_count;
	} catch {
		return undefined;
	}
}

export const load = (async ({ platform, locals }) => {
	const [playersJoined, readyMade] = await Promise.all([
		getPlayersJoined(platform),
		getReadyMade(locals)
	]);
	return { playersJoined, readyMade };
}) satisfies PageServerLoad;
