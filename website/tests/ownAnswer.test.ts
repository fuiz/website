import { afterEach, describe, expect, test } from 'bun:test';
import { readOwnAnswer, writeOwnAnswer } from '../src/routes/[[locale]]/play/ownAnswer';

const kept = 'up to the client';

describe('where own answers are kept', () => {
	const areas = ['sessionStorage', 'localStorage'] as const;

	function install(name: (typeof areas)[number]) {
		const stored = new Map<string, string>();
		const value = {
			getItem: (key: string) => stored.get(key) ?? null,
			setItem: (key: string, text: string) => void stored.set(key, text),
			removeItem: (key: string) => void stored.delete(key)
		};
		Object.defineProperty(globalThis, name, { configurable: true, value });
	}

	afterEach(() => {
		for (const name of areas) Reflect.deleteProperty(globalThis, name);
	});

	test('a tab closed by mistake finds them in the next one', () => {
		for (const name of areas) install(name);
		writeOwnAnswer(kept);
		install('sessionStorage');
		expect(readOwnAnswer()).toEqual(kept);
	});

	test('a tab still open goes by its own', () => {
		for (const name of areas) install(name);
		writeOwnAnswer(kept);
		localStorage.setItem('own_answer', 'of another game');
		expect(readOwnAnswer()).toEqual(kept);
		writeOwnAnswer(null);
		expect(readOwnAnswer()).toBeUndefined();
	});

	test('nothing breaks where storage is blocked', () => {
		writeOwnAnswer(kept);
		expect(readOwnAnswer()).toBeUndefined();
	});
});
