import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { getDrive, getFilesIdFromName, ownPage } from '../src/routes/api/gdrive/driveUtil';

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
