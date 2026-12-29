import { describe, expect, it } from 'bun:test';
import { inTurns } from '../src/lib/storage/turns';

describe('inTurns', () => {
	it('runs no more than the limit at once, and all of them, though some fail', async () => {
		const turn = inTurns(3);
		let running = 0;
		let most = 0;
		const outcomes = await Promise.allSettled(
			Array.from({ length: 20 }, (_, index) =>
				turn(async () => {
					most = Math.max(most, ++running);
					await Bun.sleep(1);
					running--;
					if (index % 4 === 0) throw new Error('refused');
					return index;
				})
			)
		);
		expect(most).toBe(3);
		expect(outcomes.filter(({ status }) => status === 'fulfilled')).toHaveLength(15);
		expect(await turn(async () => 'later')).toBe('later');
	});
});
