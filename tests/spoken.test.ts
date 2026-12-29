import { describe, expect, test } from 'bun:test';
import { news } from '$lib/game/spoken';

describe('news', () => {
	test('reads a whole first screen', () => {
		expect(news([], ['What is the capital of France?', 'Paris'])).toBe(
			'What is the capital of France? Paris.'
		);
	});

	test('leaves out what the last screen said', () => {
		expect(news(['Which planet?'], ['Time to answer', 'Which planet?', 'Mars'])).toBe(
			'Time to answer. Mars.'
		);
	});

	test('says something shown twice once', () => {
		expect(news([], ['Mars', 'Mars'])).toBe('Mars.');
	});

	test('has nothing to say when nothing changed', () => {
		expect(news(['Mars'], ['Mars'])).toBe('');
	});
});

describe('news, with pauses', () => {
	test('pauses after a percentage and a bracket', () => {
		expect(news([], ['Spring 100%', 'Jupiter (planet)', 'Really? (yes!)'])).toBe(
			'Spring 100%. Jupiter (planet). Really? (yes!)'
		);
	});
});
