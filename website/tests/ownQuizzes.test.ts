import { afterAll, beforeEach, expect, test } from 'bun:test';
import { mayHaveQuizzes, noteOwnQuizzes } from '../src/lib/landing/ownQuizzes';

const stored = new Map<string, string>();
const dataset: Record<string, string> = {};

const faked = ['localStorage', 'document', 'indexedDB'] as const;
const before = faked.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));

// Other tests run in the same place after these
afterAll(() => {
	for (const [i, name] of faked.entries()) {
		Reflect.deleteProperty(globalThis, name);
		const was = before[i];
		if (was) Object.defineProperty(globalThis, name, was);
	}
});

beforeEach(() => {
	stored.clear();
	delete dataset.quizzes;
	Object.assign(globalThis, {
		localStorage: {
			setItem: (key: string, value: string) => stored.set(key, value),
			removeItem: (key: string) => stored.delete(key)
		},
		document: { documentElement: { dataset } }
	});
});

test('remembers how many to show, but no more than fit', () => {
	noteOwnQuizzes(2);
	expect([stored.get('quizzes'), dataset.quizzes]).toEqual(['2', '2']);
	noteOwnQuizzes(40);
	expect([stored.get('quizzes'), dataset.quizzes]).toEqual(['3', '3']);
});

test('goes back to the page for newcomers once all are deleted', () => {
	noteOwnQuizzes(1);
	noteOwnQuizzes(0);
	expect(stored.has('quizzes')).toBe(false);
	expect(dataset.quizzes).toBeUndefined();
});

test('leaves the page alone for somebody who is busy on it', () => {
	noteOwnQuizzes(3, false);
	expect(stored.get('quizzes')).toBe('3');
	expect(dataset.quizzes).toBeUndefined();
});

test('looks no further when there is no database', async () => {
	Object.assign(globalThis, { indexedDB: { databases: async () => [{ name: 'other' }] } });
	expect(await mayHaveQuizzes()).toBe(false);
	Object.assign(globalThis, { indexedDB: { databases: async () => [{ name: 'FuizDB' }] } });
	expect(await mayHaveQuizzes()).toBe(true);
});
