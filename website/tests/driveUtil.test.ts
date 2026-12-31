import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import {
	generateAuthUrl,
	getDrive,
	getFilesIdFromName,
	options,
	ownPage,
	refreshToken
} from '../src/routes/api/gdrive/driveUtil';

describe('ownPage', () => {
	it('keeps pages of this site, and turns away the rest', () => {
		expect(ownPage('/de/create?a=1')).toBe('/de/create?a=1');
		for (const other of [
			'https://evil.example/x',
			'//evil.example',
			'/\\evil.example',
			'/\t/evil.example',
			'javascript:alert(1)',
			'',
			null
		]) {
			expect(ownPage(other)).toBe('/');
		}
		// Starts with `/`, but is tidied up to `//evil.example`
		expect(ownPage('/.//evil.example')).toBe('/evil.example');
	});
});

describe('Drive', () => {
	const cookies = { get: () => JSON.stringify({ access_token: 'x' }) } as never;
	const answer = (response: Response) =>
		spyOn(globalThis, 'fetch').mockImplementation((async () => response) as never);
	afterEach(() => spyOn(globalThis, 'fetch').mockRestore());

	it('puts the newest of files with the same name first', async () => {
		answer(
			Response.json({
				files: [
					{ id: 'old', properties: { versionId: '2' } },
					{ id: 'image' },
					{ id: 'new', properties: { versionId: '10' } }
				]
			})
		);
		expect(await getFilesIdFromName(getDrive(cookies), 'quiz')).toEqual([
			{ id: 'new' },
			{ id: 'old' },
			{ id: 'image' }
		]);
	});

	it('says when Google no longer knows them', async () => {
		answer(new Response('', { status: 401 }));
		expect(getFilesIdFromName(getDrive(cookies), 'quiz')).rejects.toMatchObject({ status: 401 });
	});
});

describe('refreshToken', () => {
	const tokens = { access_token: 'old', refresh_token: 'r' };
	const google = {
		AUTH_GOOGLE_ID: 'id',
		AUTH_GOOGLE_SECRET: 'secret',
		AUTH_GOOGLE_REDIRECT_URI: 'http://localhost/api/gdrive/callback'
	};
	beforeEach(() => void Object.assign(process.env, google));
	afterEach(() => {
		spyOn(globalThis, 'fetch').mockRestore();
		for (const name of Object.keys(google)) delete process.env[name];
	});
	const answer = (response: Response) =>
		spyOn(globalThis, 'fetch').mockImplementation((async () => response) as never);

	it('tells being logged out from Google not answering', async () => {
		answer(Response.json({ access_token: 'new' }));
		expect(await refreshToken(tokens)).toEqual({ access_token: 'new', refresh_token: 'r' });
		answer(new Response('', { status: 400 }));
		expect(await refreshToken(tokens)).toBeUndefined();
		answer(new Response('', { status: 503 }));
		expect(refreshToken(tokens)).rejects.toThrow('503');
	});

	it('says when the site is not set up for it', () => {
		delete process.env.AUTH_GOOGLE_SECRET;
		expect(options()).toBeUndefined();
		expect(() => generateAuthUrl('state')).toThrow();
	});
});
