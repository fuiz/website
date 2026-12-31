import { describe, expect, it } from 'bun:test';
import { inOrder, inTurns } from '../src/lib/storage/turns';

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

describe('inOrder', () => {
	it('runs what is about the same thing in order, though one fails, and the rest at once', async () => {
		const about = inOrder();
		const done: string[] = [];
		const slow = about('a', async () => {
			await Bun.sleep(5);
			done.push('a1');
			throw new Error('refused');
		});
		const after = about('a', async () => done.push('a2'));
		const other = about('b', async () => done.push('b'));
		expect(slow).rejects.toThrow('refused');
		await Promise.all([after, other]);
		expect(done).toEqual(['b', 'a1', 'a2']);
	});
});
