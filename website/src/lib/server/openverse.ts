import { env } from '$env/dynamic/private';
import type { BaseKVStore } from '$lib/kv/base';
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

/** What a search is allowed with, and until when (in milliseconds) */
export type Token = { value: string; until: number };

/** Shared quizzes are kept in the same place, but under ids that look nothing like this */
const TOKEN_KEY = 'openverse-token';
/** The store refuses to keep anything for less than a minute */
const SHORTEST = 60;

/** The one that this server used last */
let token: Token | undefined;

const works = (token: Token | null | undefined, refused?: string): token is Token =>
	!!token && token.until > Date.now() && token.value !== refused;

export async function keepToken(fresh: Token, store: BaseKVStore | undefined) {
	token = fresh;
	const seconds = Math.floor((fresh.until - Date.now()) / 1000);
	if (seconds < SHORTEST) return;
	await store?.put(TOKEN_KEY, JSON.stringify(fresh), { expirationTtl: seconds });
}

async function askForToken(): Promise<Token> {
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
	return { value: access_token, until: expiry(expires_in) };
}

/** A minute early, so that it doesn't run out on the way */
export const expiry = (seconds: number) => Date.now() + (seconds - 60) * 1000;

/**
 * Openverse gives out a few tokens an hour to each address, and on Cloudflare many sites share one.
 * So a scheduled job on GitLab gets them for fuiz.org and brings them to /api/pictures/token.
 * A site with an address of its own can simply ask.
 */
async function getToken(store: BaseKVStore | undefined, refused?: string): Promise<string> {
	if (!works(token, refused)) {
		const kept = await store?.get<Token>(TOKEN_KEY, 'json');
		if (works(kept, refused)) token = kept;
		else await keepToken(await askForToken(), store);
	}
	return token?.value ?? '';
}

export async function searchPictures(
	words: string,
	page: number,
	store?: BaseKVStore
): Promise<FoundPictures> {
	const query = new URLSearchParams({
		q: words,
		// In the public domain. Others would have to be credited wherever the quiz goes.
		license: 'cc0,pdm',
		page: String(page),
		page_size: String(PAGE_SIZE)
	});
	const ask = (value: string) =>
		fetch(`${API}images/?${query}`, {
			headers: { authorization: `Bearer ${value}` },
			signal: AbortSignal.timeout(10_000)
		});
	const first = await getToken(store);
	let response = await ask(first);
	if (response.status === 401) response = await ask(await getToken(store, first));
	if (!response.ok) throw new Error(`Openverse didn't search: ${response.status}`);
	const found = (await response.json()) as { page_count: number; results: OpenversePicture[] };
	return {
		pictures: found.results.map(foundPicture).filter((picture) => picture !== undefined),
		more: page < Math.min(found.page_count, LAST_PAGE)
	};
}
