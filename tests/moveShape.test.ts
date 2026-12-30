import { expect, test } from 'bun:test';
import {
	asKind,
	moveShape,
	pullCorner,
	resizeShape
} from '../src/lib/question-types/pin/shared/moveShape';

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

test('a corner is pulled with the one across from it staying in place', () => {
	const box = { Rectangle: { x: 0.2, y: 0.2, width: 0.4, height: 0.4 } };
	expect(pullCorner(box, { right: true, bottom: true }, { x: 0.9, y: 0.5 })).toEqual({
		Rectangle: {
			x: 0.2,
			y: 0.2,
			width: expect.closeTo(0.7),
			height: expect.closeTo(0.3)
		}
	});
	// Past the other corner it stops, and doesn't turn inside out
	expect(pullCorner(box, { right: false, bottom: false }, { x: 0.9, y: -1 })).toEqual({
		Rectangle: {
			x: expect.closeTo(0.56),
			y: expect.closeTo(0),
			width: expect.closeTo(0.04),
			height: expect.closeTo(0.6)
		}
	});
});

test('a target becomes another kind of shape in the same spot', () => {
	const box = { Rectangle: { x: 0.2, y: 0.4, width: 0.4, height: 0.2 } };
	const ellipse = asKind(box, 'Ellipse');
	expect(ellipse).toEqual({
		Ellipse: {
			center: { x: expect.closeTo(0.4), y: expect.closeTo(0.5) },
			radius_x: expect.closeTo(0.2),
			radius_y: expect.closeTo(0.1)
		}
	});
	expect(asKind(ellipse, 'Rectangle')).toMatchObject({
		Rectangle: { x: expect.closeTo(0.2), width: expect.closeTo(0.4) }
	});
});
