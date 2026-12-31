import { describe, expect, test } from 'bun:test';
import { charactersOver } from '../src/routes/[[locale]]/play/playerName';

describe('charactersOver', () => {
	test('takes thirty plain letters and no more', () => {
		expect(charactersOver('a'.repeat(30))).toBe(0);
		expect(charactersOver('a'.repeat(33))).toBe(3);
	});

	test('counts letters of other scripts by the bytes they take', () => {
		expect(charactersOver('م'.repeat(15))).toBe(0);
		expect(charactersOver('م'.repeat(16))).toBe(1);
		expect(charactersOver('王'.repeat(12))).toBe(2);
	});

	test('counts an emoji made of several as one', () => {
		expect(charactersOver('👩‍👩‍👧‍👦')).toBe(0);
		expect(charactersOver('👩‍👩‍👧‍👦👩‍👩‍👧‍👦')).toBe(1);
	});
});
