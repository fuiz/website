import { afterAll, beforeEach, expect, test } from 'bun:test';
import { notePublished, quizzesToPublish } from '../src/lib/library/toPublish';
import type { Creation } from '../src/lib/types';

const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

/** Its keys are its own properties, as in a browser */
class FakeStorage {
	getItem(key: string) {
		return (this as unknown as Record<string, string>)[key] ?? null;
	}
	setItem(key: string, value: string) {
		(this as unknown as Record<string, string>)[key] = value;
	}
}

beforeEach(() => {
	Object.defineProperty(globalThis, 'localStorage', {
		value: new FakeStorage(),
		configurable: true
	});
});

afterAll(() => {
	if (before) Object.defineProperty(globalThis, 'localStorage', before);
	else Reflect.deleteProperty(globalThis, 'localStorage');
});

const quiz = (uniqueId: string, lastEdited: number, more: Partial<Creation> = {}): Creation => ({
	id: lastEdited,
	uniqueId,
	title: uniqueId,
	lastEdited,
	slidesCount: 5,
	...more
});

const listed = (...quizzes: Creation[]) => quizzesToPublish(quizzes).map((q) => q.uniqueId);

test('lists the last one worked on first', () => {
	expect(listed(quiz('old', 1), quiz('new', 2))).toEqual(['new', 'old']);
	expect(listed()).toEqual([]);
});

test('leaves out those with no name or nothing in them', () => {
	const unfinished = [quiz('empty', 3, { slidesCount: 0 }), quiz('unnamed', 2, { title: ' ' })];
	expect(listed(...unfinished, quiz('done', 1))).toEqual(['done']);
});

test("never lists somebody else's quiz", () => {
	localStorage.setItem('copy_library_7_abc', '2 theirs');
	expect(listed(quiz('theirs', 2), quiz('mine', 1))).toEqual(['mine']);
});

test('lists one only until it is sent', () => {
	notePublished('sent');
	expect(listed(quiz('sent', 2))).toEqual([]);
});
