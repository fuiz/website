import { describe, expect, test } from 'bun:test';
import { podiumWait, podiumWaits } from '../src/routes/[[locale]]/play/podiumWait';

describe('podiumWait', () => {
	const stored = new Map<string, string>();
	const storage = {
		getItem: (key: string) => stored.get(key) ?? null,
		setItem: (key: string, value: string) => void stored.set(key, value)
	};

	test('carries on after a refresh, and starts over for another player id', () => {
		const { localStorage, sessionStorage } = globalThis;
		Object.assign(globalThis, { localStorage: storage, sessionStorage: storage });
		try {
			stored.set('12_play', 'one');
			expect(podiumWaits('12', 1000)).toBe(false);
			const whole = podiumWait('12', 0, 900, 1000);
			expect(whole).toBeGreaterThan(1000);
			expect(podiumWaits('12', 1500)).toBe(true);
			expect(podiumWait('12', 0, 900, 1500)).toBe(whole - 500);
			expect(podiumWait('12', 0, 900, 90_000)).toBe(0);
			expect(podiumWaits('12', 90_000)).toBe(false);
			stored.set('12_play', 'two');
			expect(podiumWait('12', 0, 900, 90_000)).toBe(whole);
		} finally {
			Object.assign(globalThis, { localStorage, sessionStorage });
		}
	});
});
