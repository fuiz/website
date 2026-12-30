import { readHelp } from '$lib/server/help';
import { getPlayersJoined } from '$lib/server/playersJoined';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ platform }) => {
	const [playersJoined, { fields }] = await Promise.all([
		getPlayersJoined(platform),
		readHelp('player-data')
	]);
	return { playersJoined, playerData: fields.title };
};
