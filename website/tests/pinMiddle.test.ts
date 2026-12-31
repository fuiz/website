import { expect, test } from 'bun:test';
import { middleOf } from '../src/lib/question-types/pin/shared/correctness';

test('the middle of an area is found for every shape', () => {
	expect(middleOf({ Rectangle: { x: 0.25, y: 0.5, width: 0.5, height: 0.25 } })).toEqual({
		x: 0.5,
		y: 0.625
	});
	expect(
		middleOf({ Ellipse: { center: { x: 0.3, y: 0.7 }, radius_x: 0.1, radius_y: 0.2 } })
	).toEqual({ x: 0.3, y: 0.7 });
	expect(
		middleOf({
			Polygon: {
				points: [
					{ x: 0, y: 0 },
					{ x: 0.5, y: 0.25 },
					{ x: 0.25, y: 1 }
				]
			}
		})
	).toEqual({ x: 0.25, y: 0.5 });
});
