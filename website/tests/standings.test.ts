import { describe, expect, it } from 'bun:test';
import { standingsMoves } from '../src/lib/game/standings';

const list = (text: string): [string, number][] =>
	text.split(' ').map((entry) => {
		const [name, score] = entry.split(':');
		return [name, Number(score)];
	});

describe('standingsMoves', () => {
	it('says how far each name was from its new row', () => {
		const { next, gone } = standingsMoves(list('a:9 b:8 c:7'), list('c:15 a:9 b:8'), 3);
		expect(next.map(({ name, by, before }) => [name, by, before])).toEqual([
			['c', 2, 7],
			['a', -1, 9],
			['b', -1, 8]
		]);
		expect(gone).toEqual([]);
	});

	it('brings names in from below the list, and takes others there, each on a row of its own', () => {
		const { next, gone } = standingsMoves(
			list('a:9 b:8 c:7 d:6 e:5'),
			list('e:19 d:18 a:9 b:8 c:7'),
			3
		);
		expect(next.map(({ name, by }) => [name, by])).toEqual([
			['e', 4],
			['d', 2],
			['a', -2]
		]);
		expect(gone.map(({ name, by }) => [name, by])).toEqual([
			['b', -2],
			['c', -2]
		]);
	});

	it('takes in who has only just joined, and lets go of who was removed', () => {
		const { next, gone } = standingsMoves(list('a:9 b:8'), list('new:20 a:9'), 2);
		expect(next[0]).toEqual({ name: 'new', score: 20, before: 0, by: 2 });
		expect(gone).toEqual([{ name: 'b', score: 8, before: 8, by: -1 }]);
	});

	it('gives the places before and after, none to those without points', () => {
		const { places } = standingsMoves(list('a:9 b:8 c:0'), list('a:9 b:9 c:0'), 3);
		expect(places).toEqual([
			{ before: '1', now: '1' },
			{ before: '2', now: '1' },
			{ before: '', now: '' }
		]);
	});
});
