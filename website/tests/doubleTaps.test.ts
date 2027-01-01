import { describe, expect, test } from 'bun:test';
import { ignoreDoubleTaps } from '../src/lib/question-types/common/player/earlyTaps';

/** The buttons a run of clicks gets through to, each given as [button, time, count]. */
function reached(clicks: [string, number, number][]): string[] {
	class FakeElement {
		constructor(readonly name: string) {}
		closest() {
			return buttons[this.name];
		}
	}
	const buttons: Record<string, FakeElement> = {};
	for (const [name] of clicks) buttons[name] ??= new FakeElement(name);
	const before = globalThis.Element;
	globalThis.Element = FakeElement as unknown as typeof Element;
	try {
		let listener: (event: unknown) => void = () => {};
		ignoreDoubleTaps({
			addEventListener: (_: string, given: typeof listener) => {
				listener = given;
			},
			removeEventListener: () => {}
		} as unknown as HTMLElement);
		return clicks
			.filter(([name, timeStamp, detail]) => {
				let stopped = false;
				listener({
					target: buttons[name],
					timeStamp,
					detail,
					preventDefault: () => {},
					stopPropagation: () => {
						stopped = true;
					}
				});
				return !stopped;
			})
			.map(([name, at]) => `${name}${at}`);
	} finally {
		globalThis.Element = before;
	}
}

describe('two quick taps', () => {
	test('on one button count once', () => {
		expect(
			reached([
				['a', 0, 1],
				['a', 120, 2]
			])
		).toEqual(['a0']);
	});
	test('count apart when they are on two buttons, or not so quick', () => {
		expect(
			reached([
				['a', 0, 1],
				['b', 120, 1],
				['b', 700, 1]
			])
		).toEqual(['a0', 'b120', 'b700']);
	});
	test('from the keyboard always count', () => {
		expect(
			reached([
				['a', 0, 0],
				['a', 100, 0]
			])
		).toEqual(['a0', 'a100']);
	});
});
