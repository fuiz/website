import type { PinPoint, PinShape } from '$lib/types';

/** Allowance for rounding at the edge, as the server makes: `0.1 + 0.2` is more than 0.3. */
const EDGE_SLACK = 1e-9;

/** Sorts a pair so a shape dragged out backwards still describes its box. */
function ordered(a: number, b: number): [number, number] {
	return a <= b ? [a, b] : [b, a];
}

/** Even-odd ray casting, mirroring the server's `contains_in_polygon`. */
function insidePolygon(points: PinPoint[], probe: PinPoint): boolean {
	if (points.length < 3) return false;
	let inside = false;
	let previous = points[points.length - 1];
	for (const current of points) {
		if (current.y > probe.y !== previous.y > probe.y) {
			const span = previous.y - current.y;
			if (span !== 0) {
				const crossingX = ((previous.x - current.x) * (probe.y - current.y)) / span + current.x;
				if (probe.x < crossingX) inside = !inside;
			}
		}
		previous = current;
	}
	return inside;
}

/**
 * Whether a pin landed inside the target, mirroring the server's test in
 * `game/logic/src/fuiz/pin.rs`.
 *
 * A degenerate shape contains nothing, and the safe reading is that nobody scores
 * rather than everybody.
 */
export function isPinOnTarget(pin: PinPoint | undefined, shape: PinShape | undefined): boolean {
	if (!pin || !shape) return false;

	if ('Rectangle' in shape) {
		const { x, y, width, height } = shape.Rectangle;
		const [left, right] = ordered(x, x + width);
		const [top, bottom] = ordered(y, y + height);
		return (
			pin.x >= left - EDGE_SLACK &&
			pin.x <= right + EDGE_SLACK &&
			pin.y >= top - EDGE_SLACK &&
			pin.y <= bottom + EDGE_SLACK
		);
	}

	if ('Ellipse' in shape) {
		const { center, radius_x, radius_y } = shape.Ellipse;
		if (!(radius_x > 0) || !(radius_y > 0)) return false;
		const dx = (pin.x - center.x) / radius_x;
		const dy = (pin.y - center.y) / radius_y;
		return dx * dx + dy * dy <= 1 + EDGE_SLACK;
	}

	return insidePolygon(shape.Polygon.points, pin);
}

/** The middle of a shape, to say in words where it is. */
export function middleOf(shape: PinShape): PinPoint {
	if ('Rectangle' in shape) {
		const { x, y, width, height } = shape.Rectangle;
		return { x: x + width / 2, y: y + height / 2 };
	}
	if ('Ellipse' in shape) return shape.Ellipse.center;
	const xs = shape.Polygon.points.map(({ x }) => x);
	const ys = shape.Polygon.points.map(({ y }) => y);
	return {
		x: (Math.min(...xs) + Math.max(...xs)) / 2,
		y: (Math.min(...ys) + Math.max(...ys)) / 2
	};
}

/** True when the shape encloses no area, so nothing could ever be correct. */
export function isDegenerateShape(shape: PinShape | undefined | null): boolean {
	if (!shape) return true;
	if ('Rectangle' in shape) {
		return Math.abs(shape.Rectangle.width) < 1e-4 || Math.abs(shape.Rectangle.height) < 1e-4;
	}
	if ('Ellipse' in shape) {
		return shape.Ellipse.radius_x < 1e-4 || shape.Ellipse.radius_y < 1e-4;
	}
	return shape.Polygon.points.length < 3;
}
