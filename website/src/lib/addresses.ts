import { env } from '$env/dynamic/public';

/**
 * The servers are at the same address as the website, so that is all an app or somebody running
 * their own Fuiz has to know. Running them apart, as in development, needs the variables.
 */
const game = () => env.PUBLIC_BACKEND_URL || env.PUBLIC_PLAY_URL + '/api/game';
const images = () => env.PUBLIC_CORKBOARD_URL || env.PUBLIC_PLAY_URL + '/api/images';

/** On the server that runs games. */
export function gameUrl(path: string): string {
	return game() + path;
}

/** The connection a player or host follows a game over. */
export function gameSocketUrl(code: string, watcherId: string): string {
	return `${game().replace(/^http/, 'ws')}/watch/${code}/${watcherId}`;
}

/** On the server that holds the pictures of games. */
export function imagesUrl(path: string): string {
	return images() + path;
}
