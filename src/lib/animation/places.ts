/** Where a thing is seen on the screen, how large, and how it looks. */
export type Place = {
	/** The middle of it */
	x: number;
	y: number;
	width: number;
	height: number;
	fontSize: number;
	opacity: number;
	background: string;
};

type Size = { width: number; height: number };

/** The size a picture is seen at in its box, without the empty room beside or above it. */
export function seenSize(box: Size, natural: Size | undefined): Size {
	if (!natural || natural.width <= 0 || natural.height <= 0) return box;
	const scale = Math.min(box.width / natural.width, box.height / natural.height);
	return { width: natural.width * scale, height: natural.height * scale };
}

export type SizedBy = 'text' | 'picture' | 'box' | 'nothing';

/** Lines broken at other words can't be the same text at another size, and would run off the side. */
function textScale(from: Place, to: Place): number {
	const lines = (place: Place) => place.height / place.fontSize;
	return Math.abs(lines(from) - lines(to)) < 1 ? from.fontSize / to.fontSize : 1;
}

/** The transform that puts a thing back where it was, or nothing if it is still there. */
export function backTo(from: Place, to: Place, by: SizedBy): string | undefined {
	const x = from.x - to.x;
	const y = from.y - to.y;
	const across = by === 'text' ? textScale(from, to) : by === 'nothing' ? 1 : from.width / to.width;
	const down = by === 'box' ? from.height / to.height : across;
	const isSame = [across, down].every((scale) => Math.abs(scale - 1) < 0.01);
	if (Math.abs(x) < 1 && Math.abs(y) < 1 && isSame) return undefined;
	return `translate(${x}px, ${y}px) scale(${across}, ${down})`;
}

/** Whether any of it could be seen. What was scrolled away didn't come from anywhere. */
export function isInView({ x, y, width, height }: Place, view: Size): boolean {
	return (
		x + width / 2 > 0 &&
		x - width / 2 < view.width &&
		y + height / 2 > 0 &&
		y - height / 2 < view.height
	);
}

/** Things by name. Several may share one, and are then told apart by their order. */
export class Named<T> {
	#all = new Map<string, T[]>();

	add(name: string, value: T) {
		const others = this.#all.get(name);
		if (others) others.push(value);
		else this.#all.set(name, [value]);
	}

	/** The next one of that name, which is then taken. */
	take(name: string): T | undefined {
		return this.#all.get(name)?.shift();
	}
}

/** How long a thing waits for those before it, however many there are. */
export function delayOf(turn: string | undefined): number {
	return 40 + Math.min(Number(turn) || 0, 6) * 35;
}
