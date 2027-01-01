import { afterAll, expect, test } from 'bun:test';
import { fillInForOlderBrowsers } from '../src/lib/browser/olderBrowsers';

const { toSorted } = Array.prototype;
const { timeout } = AbortSignal;

afterAll(() => {
	Array.prototype.toSorted = toSorted;
	AbortSignal.timeout = timeout;
});

test('sorts a copy and gives up on time where the browser cannot', async () => {
	Reflect.deleteProperty(Array.prototype, 'toSorted');
	Reflect.deleteProperty(AbortSignal, 'timeout');
	fillInForOlderBrowsers();

	const numbers = [3, 1, 2];
	expect(numbers.toSorted((a, b) => b - a)).toEqual([3, 2, 1]);
	expect(numbers).toEqual([3, 1, 2]);
	expect(Object.keys(numbers)).toEqual(['0', '1', '2']);

	const signal = AbortSignal.timeout(5);
	expect(signal.aborted).toBe(false);
	await Bun.sleep(20);
	expect(signal.aborted).toBe(true);
	expect(signal.reason.name).toBe('TimeoutError');
});
