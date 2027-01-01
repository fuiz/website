import { afterEach, describe, expect, test } from 'bun:test';
import { remembered } from '../src/lib/remembered';

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function storage(get: () => unknown) {
	Object.defineProperty(globalThis, 'localStorage', { configurable: true, get });
}

afterEach(() => {
	remembered.forget('theme');
	if (original) Object.defineProperty(globalThis, 'localStorage', original);
	else Reflect.deleteProperty(globalThis, 'localStorage');
});

describe('remembered', () => {
	test('works for the visit when storage is blocked', () => {
		storage(() => {
			throw new Error('denied');
		});
		expect(remembered.get('theme')).toBeUndefined();
		remembered.set('theme', 'dark');
		expect(remembered.get('theme')).toBe('dark');
		remembered.forget('theme');
		expect(remembered.get('theme')).toBeUndefined();
	});

	test('keeps what a full storage refuses, over what it still holds', () => {
		storage(() => ({
			getItem: () => 'light',
			setItem: () => {
				throw new Error('full');
			},
			removeItem: () => {}
		}));
		remembered.set('theme', 'dark');
		expect(remembered.get('theme')).toBe('dark');
	});
});
