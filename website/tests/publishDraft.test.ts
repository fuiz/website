import { afterAll, beforeEach, describe, expect, it } from 'bun:test';
import { publishDraft } from '../src/routes/[[locale]]/publish/draft';

const fields = {
	author: 'Ada',
	language: 'de',
	subjects: ['Math'],
	grades: [],
	agreed: true
};
const image = (data: string) => ({ Image: { Base64: { data, alt: '' } } });

let room: number;
beforeEach(() => {
	const kept = new Map<string, string>();
	room = 1000;
	globalThis.sessionStorage = {
		getItem: (key: string) => kept.get(key) ?? null,
		setItem: (key: string, value: string) => {
			if (value.length > room) throw new Error('full');
			kept.set(key, value);
		},
		removeItem: (key: string) => kept.delete(key)
	} as unknown as Storage;
});

// Other tests run in the same place after these
afterAll(() => void Reflect.deleteProperty(globalThis, 'sessionStorage'));

describe('publishDraft', () => {
	it('keeps what was filled in, for that quiz alone', () => {
		publishDraft(1).keepFields(fields);
		publishDraft(1).keepCover(null, []);
		expect(publishDraft(1).fields()).toEqual(fields);
		expect(publishDraft(1).cover([])).toBeNull();
		expect(publishDraft(2).fields()).toBeUndefined();
	});

	it('drops an earlier cover when the new one is too big to keep', () => {
		const draft = publishDraft(1);
		draft.keepCover(image('small'), []);
		expect(draft.cover([])).toEqual(image('small'));
		draft.keepCover(image('x'.repeat(2000)), []);
		expect(draft.cover([])).toBeUndefined();
	});

	it("remembers one of the quiz's own pictures however big, until it leaves the quiz", () => {
		const draft = publishDraft(1);
		const big = image('x'.repeat(2000));
		draft.keepCover(big, [image('small'), big]);
		expect(draft.cover([image('small'), big])).toBe(big);
		expect(draft.cover([image('small')])).toBeUndefined();
	});

	it('forgets all of it', () => {
		const draft = publishDraft(1);
		draft.keepFields(fields);
		draft.keepCover(image('small'), []);
		draft.forget();
		expect(draft.fields()).toBeUndefined();
		expect(draft.cover([])).toBeUndefined();
	});
});
