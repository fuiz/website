import { expect, test } from 'bun:test';
import { load } from '../src/routes/[[locale]]/publish/+page.server';

test('opening the publish page signed out stays on it, instead of leaving for GitLab', async () => {
	const cookies = { get: () => undefined, set: () => {}, delete: () => {} };
	const url = new URL('https://fuiz.org/publish?id=1');
	const result = await load({ cookies, url, locals: {} } as unknown as Parameters<typeof load>[0]);
	expect(result).toEqual({ account: undefined, others: [] });
});
