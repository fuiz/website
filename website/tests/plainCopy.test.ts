import { describe, expect, it } from 'bun:test';
import { plainCopy } from '../src/lib/util';

describe('plainCopy', () => {
	it('copies everything but stays apart from the original', () => {
		const original = { slides: [{ title: 'a', media: undefined, area: null }], count: 2 };
		const copy = plainCopy(original);
		expect(copy).toEqual(original);
		copy.slides[0].title = 'b';
		expect(original.slides[0].title).toBe('a');
	});
});
