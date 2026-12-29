import { expect, test } from 'bun:test';
import { moveShape, resizeShape } from '../src/lib/question-types/pin/editor/moveShape';

test('a target moves and stops at the edges of the picture', () => {
	const ellipse = { Ellipse: { center: { x: 0.5, y: 0.5 }, radius_x: 0.1, radius_y: 0.2 } };
	expect(moveShape(ellipse, 0.1, 0)).toEqual({
		Ellipse: {
			center: { x: expect.closeTo(0.6), y: expect.closeTo(0.5) },
			radius_x: expect.closeTo(0.1),
			radius_y: expect.closeTo(0.2)
		}
	});
	expect(moveShape(ellipse, 0, 5)).toMatchObject({
		Ellipse: { center: { y: expect.closeTo(0.8) } }
	});
});

test('a rectangle dragged out backwards keeps its place', () => {
	const box = { Rectangle: { x: 0.6, y: 0.6, width: -0.2, height: -0.2 } };
	expect(moveShape(box, 0, 0)).toEqual({
		Rectangle: {
			x: expect.closeTo(0.4),
			y: expect.closeTo(0.4),
			width: expect.closeTo(0.2),
			height: expect.closeTo(0.2)
		}
	});
});

test('an outline grows around its middle and never shrinks to nothing', () => {
	const triangle = {
		Polygon: {
			points: [
				{ x: 0.4, y: 0.4 },
				{ x: 0.6, y: 0.4 },
				{ x: 0.5, y: 0.6 }
			]
		}
	};
	const wider = resizeShape(triangle, 0.2, 0);
	expect(wider).toMatchObject({
		Polygon: {
			points: [{ x: expect.closeTo(0.3) }, { x: expect.closeTo(0.7) }, { x: expect.closeTo(0.5) }]
		}
	});
	const tiny = resizeShape(triangle, -5, -5) as typeof triangle;
	expect(tiny.Polygon.points[1].x - tiny.Polygon.points[0].x).toBeCloseTo(0.04);
});
