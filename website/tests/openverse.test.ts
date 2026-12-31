import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { SQLiteKVStore } from '../src/lib/kv/sqlite';
import { expiry, keepToken, searchPictures } from '../src/lib/server/openverse';
import { POST } from '../src/routes/api/pictures/token/+server';

const real = globalThis.fetch;
/** What was asked of Openverse: the token of each search, or "new token" */
let asked: string[];
/** Whether Openverse gives out tokens, and the ones it takes */
let generous: boolean;
let good: string[];
let store: SQLiteKVStore;

beforeEach(async () => {
	process.env.OPENVERSE_CLIENT_ID = 'id';
	process.env.OPENVERSE_CLIENT_SECRET = 'secret';
	asked = [];
	generous = true;
	good = ['given'];
	store = new SQLiteKVStore(':memory:', 'kv_share');
	// Forgets the one from the test before
	await keepToken({ value: 'old', until: 0 }, undefined);
	globalThis.fetch = (async (url: string, init: RequestInit) => {
		if (url.includes('auth_tokens')) {
			asked.push('new token');
			if (!generous) return new Response('', { status: 429 });
			return Response.json({ access_token: 'given', expires_in: 43200 });
		}
		const token = new Headers(init.headers).get('authorization')?.slice(7) ?? '';
		asked.push(token);
		if (!good.includes(token)) return new Response('', { status: 401 });
		return Response.json({ page_count: 1, results: [] });
	}) as typeof fetch;
});

afterEach(() => {
	globalThis.fetch = real;
	delete process.env.OPENVERSE_CLIENT_ID;
	delete process.env.OPENVERSE_CLIENT_SECRET;
});

const bring = (secret: string, body: unknown) =>
	(POST as unknown as (event: unknown) => Promise<Response>)({
		request: new Request('http://localhost/api/pictures/token', {
			method: 'POST',
			headers: { authorization: `Bearer ${secret}` },
			body: JSON.stringify(body)
		}),
		locals: { shareStore: store }
	}).then(
		(response) => response.status,
		(thrown) => thrown.status
	);

describe('the token for Openverse', () => {
	test('is asked for once, then used again', async () => {
		await searchPictures('sun', 1, store);
		await searchPictures('moon', 1, store);
		expect(asked).toEqual(['new token', 'given', 'given']);
	});

	test('that a job brought is found by another server, which asks for none', async () => {
		generous = false;
		good = ['brought'];
		expect(await bring('secret', { access_token: 'brought', expires_in: 43200 })).toBe(200);
		await keepToken({ value: 'old', until: 0 }, undefined);
		await searchPictures('sun', 1, store);
		expect(asked).toEqual(['brought']);
	});

	test('is replaced by the one that was brought since, when Openverse refuses it', async () => {
		generous = false;
		good = ['brought'];
		await store.put('openverse-token', JSON.stringify({ value: 'brought', until: expiry(43200) }));
		await keepToken({ value: 'refused', until: expiry(43200) }, undefined);
		await searchPictures('sun', 1, store);
		expect(asked).toEqual(['refused', 'brought']);
	});

	test('is asked for anew when the one that was brought is refused too', async () => {
		await keepToken({ value: 'refused', until: expiry(43200) }, store);
		await searchPictures('sun', 1, store);
		expect(asked).toEqual(['refused', 'new token', 'given']);
	});

	test('is taken only from who has the secret, and only when it is one', async () => {
		const token = { access_token: 'brought', expires_in: 43200 };
		expect(await bring('guess', token)).toBe(401);
		expect(await bring('', token)).toBe(401);
		expect(await bring('secret', { detail: 'Too many requests' })).toBe(400);
		expect(await bring('secret', { ...token, expires_in: 10 })).toBe(400);
		expect(await store.get('openverse-token')).toBeNull();
	});
});
