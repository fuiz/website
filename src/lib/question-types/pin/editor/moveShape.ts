import type { PinShape } from '$lib/types';

/** The least a target can shrink to, of the picture's width or height */
const SMALLEST = 0.04;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type Box = { x: number; y: number; width: number; height: number };

function boxOf(shape: PinShape): Box {
	if ('Rectangle' in shape) {
		// One dragged out backwards has negative sides
		const { x, y, width, height } = shape.Rectangle;
		return {
			x: Math.min(x, x + width),
			y: Math.min(y, y + height),
			width: Math.abs(width),
			height: Math.abs(height)
		};
	}
	if ('Ellipse' in shape) {
		const { center, radius_x, radius_y } = shape.Ellipse;
		return {
			x: center.x - radius_x,
			y: center.y - radius_y,
			width: radius_x * 2,
			height: radius_y * 2
		};
	}
	const xs = shape.Polygon.points.map(({ x }) => x);
	const ys = shape.Polygon.points.map(({ y }) => y);
	const [x, y] = [Math.min(...xs), Math.min(...ys)];
	return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** The same shape, stretched from the box around it into another one */
function fitInto(shape: PinShape, from: Box, to: Box): PinShape {
	if ('Rectangle' in shape) return { Rectangle: to };
	if ('Ellipse' in shape) {
		return {
			Ellipse: {
				center: { x: to.x + to.width / 2, y: to.y + to.height / 2 },
				radius_x: to.width / 2,
				radius_y: to.height / 2
			}
		};
	}
	const along = (at: number, start: number, size: number, newStart: number, newSize: number) =>
		size > 0 ? newStart + ((at - start) / size) * newSize : newStart;
	return {
		Polygon: {
			points: shape.Polygon.points.map(({ x, y }) => ({
				x: along(x, from.x, from.width, to.x, to.width),
				y: along(y, from.y, from.height, to.y, to.height)
			}))
		}
	};
}

/** Moves a target over the picture, stopping at its edges. */
export function moveShape(shape: PinShape, dx: number, dy: number): PinShape {
	const box = boxOf(shape);
	return fitInto(shape, box, {
		...box,
		x: clamp(box.x + dx, 0, Math.max(0, 1 - box.width)),
		y: clamp(box.y + dy, 0, Math.max(0, 1 - box.height))
	});
}

/** Makes a target wider or higher around its middle, within the picture. */
export function resizeShape(shape: PinShape, dw: number, dh: number): PinShape {
	const box = boxOf(shape);
	const width = clamp(box.width + dw, SMALLEST, 1);
	const height = clamp(box.height + dh, SMALLEST, 1);
	return fitInto(shape, box, {
		x: clamp(box.x + (box.width - width) / 2, 0, 1 - width),
		y: clamp(box.y + (box.height - height) / 2, 0, 1 - height),
		width,
		height
	});
}
