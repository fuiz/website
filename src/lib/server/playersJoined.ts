/** How many players there have been in all games, unless it can't be asked for */
export async function getPlayersJoined(
	platform: Readonly<App.Platform> | undefined
): Promise<number | undefined> {
	try {
		return (await platform?.env?.COUNTER?.getAllCounts())?.player_count;
	} catch {
		return undefined;
	}
}
