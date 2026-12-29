import { expect, it } from 'bun:test';
import { listIn, OpenAICompatibleAI } from '../src/lib/ai/openai';

it('finds the keywords in whatever a model puts them in', () => {
	expect(listIn('{"keywords":["sun","moon"]}')).toBe('["sun","moon"]');
	expect(listIn('["sun","moon"]')).toBe('["sun","moon"]');
	expect(listIn('sorry')).toBe('sorry');
	expect(listIn(undefined)).toBeUndefined();
});

it('goes without keywords when nobody answers', async () => {
	const ai = new OpenAICompatibleAI('http://localhost:1', undefined, 'none');
	expect(await ai.generateKeywords('', '')).toBeNull();
});
