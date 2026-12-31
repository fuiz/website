/** A row of pictures: which ones, and how much of the box it takes, from 0 to 1 */
export type PictureRow = { from: number; to: number; height: number; width: number };

/** How much taller or shorter than they are rows may be, which cuts that much off the pictures */
const STRETCH = 1.2;

/** Shares pictures out over `count` rows, in their order, each about as wide in total */
function share(shapes: number[], count: number): [from: number, to: number][] {
	const whole = shapes.reduce((sum, shape) => sum + shape, 0);
	const rows: [number, number][] = [];
	let from = 0;
	let used = 0;
	for (let row = 1; row <= count; row++) {
		let to = from;
		// At least one, and one left over for each row to come
		while (
			to < shapes.length - (count - row) &&
			(to === from || row === count || used + shapes[to] / 2 < (whole * row) / count)
		) {
			used += shapes[to++];
		}
		rows.push([from, to]);
		from = to;
	}
	return rows;
}

/**
 * Lays pictures of any shape out in rows without gaps between them, as in a gallery of photos.
 *
 * @param shapes the width of each over its height
 * @param box the same of what they go in
 */
export function pictureRows(shapes: number[], box: number): PictureRow[] {
	if (shapes.length === 0) return [];
	let best: { rows: PictureRow[]; total: number } | undefined;
	for (let count = 1; count <= shapes.length; count++) {
		const rows = share(shapes, count).map(([from, to]) => {
			const width = shapes.slice(from, to).reduce((sum, shape) => sum + shape, 0);
			return { from, to, height: box / width, width: 1 };
		});
		const total = rows.reduce((sum, { height }) => sum + height, 0);
		if (!best || Math.abs(Math.log(total)) < Math.abs(Math.log(best.total))) best = { rows, total };
	}
	const { rows, total } = best as NonNullable<typeof best>;
	const stretch = Math.min(STRETCH, Math.max(1 / STRETCH, 1 / total));
	// So few that they would still be too tall: smaller as a whole, with room beside them
	const shrink = Math.min(1, 1 / (total * stretch));
	return rows.map((row) => ({ ...row, height: row.height * stretch * shrink, width: shrink }));
}
