import { describe, expect, it } from 'bun:test';
import { replyParts } from '../src/lib/feedback/recap/replyParts';

const wrong = (...args: Parameters<typeof replyParts>) =>
	replyParts(...args)
		?.filter((part) => part.wrong)
		.map((part) => part.text);

describe('a past reply of several parts', () => {
	const choices = [
		{ text: 'Paris, France', correct: true },
		{ text: 'Paris', correct: false },
		{ text: 'Rome', correct: true },
		{ text: 'Oslo', correct: false }
	];

	it('has only the items out of their place wrong', () => {
		expect(replyParts('B → A → C', 'A → B → C', undefined)).toEqual([
			{ text: 'B', wrong: true },
			{ text: ' → ', wrong: false },
			{ text: 'A', wrong: true },
			{ text: ' → ', wrong: false },
			{ text: 'C', wrong: false }
		]);
	});

	it('has only the wrong picks wrong, commas or not', () => {
		expect(wrong('Oslo, Paris, France', 'Paris, France, Rome', choices)).toEqual(['Oslo']);
		expect(wrong('Paris, Rome, Paris, France', '', choices)).toEqual(['Paris']);
		const parts = replyParts('Rome, Oslo', 'Paris, France, Rome', choices);
		expect(parts?.map(({ text }) => text).join('')).toBe('Rome, Oslo');
	});

	it('is one reply when only one was picked or typed', () => {
		expect(replyParts('Paris, France', 'Rome', choices)).toBeUndefined();
		expect(replyParts('Oslo', 'Rome', choices)).toBeUndefined();
		expect(replyParts('Oslo', 'Rome', undefined)).toBeUndefined();
		expect(replyParts('a → b', 'c', undefined)).toBeUndefined();
	});

	it('calls nothing wrong that may be right, when the choices are gone', () => {
		expect(wrong('Rome, Oslo', 'Paris, Rome', undefined)).toEqual([]);
		expect(replyParts('Oslo, Bern', 'Paris, Rome', undefined)).toBeUndefined();
	});
});
