import { env } from '$env/dynamic/private';
import { type FoundPictures, foundPicture, type OpenversePicture } from '$lib/media/pictureSearch';

/**
 * Searches Openverse, a catalogue of free pictures that belongs to WordPress. Without an account it
 * answers ten searches a day, so there is no search at all until these are set:
 *
 *   OPENVERSE_CLIENT_ID, OPENVERSE_CLIENT_SECRET: from https://api.openverse.org/v1/#tag/auth
 */
const API = 'https://api.openverse.org/v1/';

/** How many fill the panel they are shown in */
const PAGE_SIZE = 12;
/** Openverse has no results past these */
export const LAST_PAGE = 20;

export const canSearchPictures = () => !!(env.OPENVERSE_CLIENT_ID && env.OPENVERSE_CLIENT_SECRET);

let token: { value: string; until: number } | undefined;

async function getToken(): Promise<string> {
	if (token && token.until > Date.now()) return token.value;
	const response = await fetch(`${API}auth_tokens/token/`, {
		method: 'POST',
		body: new URLSearchParams({
			grant_type: 'client_credentials',
			client_id: env.OPENVERSE_CLIENT_ID ?? '',
			client_secret: env.OPENVERSE_CLIENT_SECRET ?? ''
		}),
		signal: AbortSignal.timeout(10_000)
	});
	if (!response.ok) throw new Error(`Openverse gave no token: ${response.status}`);
	const { access_token, expires_in } = (await response.json()) as {
		access_token: string;
		expires_in: number;
	};
	// A minute early, so that it doesn't run out on the way
	token = { value: access_token, until: Date.now() + (expires_in - 60) * 1000 };
	return access_token;
}

export async function searchPictures(words: string, page: number): Promise<FoundPictures> {
	const query = new URLSearchParams({
		q: words,
		// In the public domain. Others would have to be credited wherever the quiz goes.
		license: 'cc0,pdm',
		page: String(page),
		page_size: String(PAGE_SIZE)
	});
	const ask = async () =>
		fetch(`${API}images/?${query}`, {
			headers: { authorization: `Bearer ${await getToken()}` },
			signal: AbortSignal.timeout(10_000)
		});
	let response = await ask();
	if (response.status === 401) {
		token = undefined;
		response = await ask();
	}
	if (!response.ok) throw new Error(`Openverse didn't search: ${response.status}`);
	const found = (await response.json()) as { page_count: number; results: OpenversePicture[] };
	return {
		pictures: found.results.map(foundPicture).filter((picture) => picture !== undefined),
		more: page < Math.min(found.page_count, LAST_PAGE)
	};
}
