import { describe, expect, it } from 'bun:test';
import { pictureRows } from '../src/lib/media/pictureRows';

const total = (shapes: number[], box = 1.8) =>
	pictureRows(shapes, box).reduce((sum, { height }) => sum + height, 0);

describe('rows of pictures', () => {
	it('fill the box, with every picture once and in order', () => {
		const shapes = [1.52, 1.33, 1.51, 1.5, 0.67, 1.78, 1.33, 1.33, 1.5, 1.38, 0.66, 2.4];
		const rows = pictureRows(shapes, 1.8);
		expect(rows[0].from).toBe(0);
		expect(rows.at(-1)?.to).toBe(12);
		for (const [i, row] of rows.entries()) {
			expect(row.to).toBeGreaterThan(row.from);
			if (i) expect(row.from).toBe(rows[i - 1].to);
		}
		expect(total(shapes)).toBeCloseTo(1);
	});

	it('never run past the box, however few there are', () => {
		for (const shapes of [[1], [0.6], [3], [0.6, 0.6], [1.5, 1.5, 1.5], Array(12).fill(0.6)]) {
			expect(total(shapes)).toBeLessThan(1.0001);
			expect(total(shapes, 0.8)).toBeLessThan(1.0001);
		}
		expect(pictureRows([], 1.8)).toEqual([]);
	});
});
