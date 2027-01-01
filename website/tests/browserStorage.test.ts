import { describe, expect, test } from 'bun:test';
import { type Browser, daysKept, isSeparateApp } from '../src/lib/browser/browserStorage';

const browser = (its: Partial<Browser> = {}): Browser => ({
	vendor: 'Google Inc.',
	hasViewTransitions: true,
	isApp: false,
	...its
});
const safari = 'Apple Computer, Inc.';

describe('what a browser does with the quizzes', () => {
	test('Safari deletes them after 30 days, and before Safari 18 after 7', () => {
		expect(daysKept(browser({ vendor: safari }))).toBe(30);
		expect(daysKept(browser({ vendor: safari, hasViewTransitions: false }))).toBe(7);
	});

	test('the app from Safari keeps them, but has its own', () => {
		const app = browser({ vendor: safari, isApp: true });
		expect(daysKept(app)).toBeUndefined();
		expect(isSeparateApp(app)).toBe(true);
	});

	test('Chrome and Firefox do neither, also as an app', () => {
		for (const vendor of ['Google Inc.', '']) {
			for (const isApp of [false, true]) {
				expect(daysKept(browser({ vendor, isApp }))).toBeUndefined();
				expect(isSeparateApp(browser({ vendor, isApp }))).toBe(false);
			}
		}
	});
});
