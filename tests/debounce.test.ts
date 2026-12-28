import { describe, expect, it } from 'bun:test';
import { debounce } from '../src/lib/util';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('debounce', () => {
	it('runs once after the calls stop', async () => {
		let runs = 0;
		const save = debounce(() => runs++, 20);
		save();
		save();
		expect(runs).toBe(0);
		await wait(60);
		expect(runs).toBe(1);
	});

	it('runs what is waiting at once when flushed, and not again', async () => {
		let runs = 0;
		const save = debounce(() => runs++, 20);
		save();
		save.flush();
		expect(runs).toBe(1);
		await wait(60);
		expect(runs).toBe(1);
	});

	it('does nothing when flushed with nothing waiting', async () => {
		let runs = 0;
		const save = debounce(() => runs++, 10);
		save.flush();
		expect(runs).toBe(0);
		save();
		await wait(40);
		save.flush();
		expect(runs).toBe(1);
	});
});
